// 하늘의 비행기 수천 대. 자리 옮기기와 기수 돌리기를 모두 그래픽 카드에서 해, 매 프레임 계산할 것이 없습니다.

import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  LinearFilter,
  Points,
  ShaderMaterial,
  Vector2,
} from 'three'
import { latLonToVector3 } from '@/shared/lib'
import { PLANE_KINDS } from '../../model/now'
import type { Plane } from '../../model/now'
import { PLANE_PATHS } from '../../model/planeShapes'

const DEG = Math.PI / 180
const EARTH_M = 6_371_000
/** 땅 위로 띄운 높이. 실제 높이(10km)는 겉면에 묻혀 보이지 않음 */
const LIFT = 1.006

const VERTEX = /* glsl */ `
attribute vec3 aWay;
attribute vec2 aMove;
attribute vec3 aLook;
uniform float uTime;
uniform vec2 uView;
uniform float uGrow;
varying vec2 vTurn;
varying vec2 vLook;
void main() {
  // 마지막으로 들은 자리에서 같은 빠르기로 큰 원을 따라감. 30분이 지나면 그 자리에 둠
  float turn = aMove.x * clamp(uTime - aMove.y, 0.0, 1800.0);
  vec3 here = position * cos(turn) + aWay * sin(turn);
  vec3 ahead = aWay * cos(turn) - position * sin(turn);
  vec4 at = projectionMatrix * modelViewMatrix * vec4(here * ${LIFT.toFixed(3)}, 1.0);
  vec4 to = projectionMatrix * modelViewMatrix * vec4((here + ahead * 0.01) * ${LIFT.toFixed(3)}, 1.0);
  vTurn = normalize((to.xy / to.w - at.xy / at.w) * uView + vec2(1e-6, 0.0));
  vLook = aLook.yz;
  gl_Position = at;
  gl_PointSize = aLook.x * uGrow;
}`
const FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D uShapes;
varying vec2 vTurn;
varying vec2 vLook;
void main() {
  vec2 p = (gl_PointCoord - 0.5) * vec2(1.0, -1.0);
  // 그림은 위를 보고 있으므로 나는 쪽으로 돌림
  vec2 q = vec2(p.x * vTurn.y - p.y * vTurn.x, p.x * vTurn.x + p.y * vTurn.y);
  if (abs(q.x) > 0.48 || abs(q.y) > 0.48) discard;
  vec4 shape = texture2D(uShapes, vec2((q.x + 0.5 + vLook.x) / ${PLANE_KINDS.length.toFixed(1)}, q.y + 0.5));
  if (shape.a < 0.05) discard;
  // 낮으면 주황, 오르내리는 중간은 하늘색, 순항 높이는 보라
  vec3 colour = mix(vec3(1.0, 0.74, 0.38), vec3(0.55, 0.88, 0.96), smoothstep(1.2, 3.5, vLook.y));
  colour = mix(colour, vec3(0.7, 0.64, 1.0), smoothstep(6.5, 9.5, vLook.y));
  gl_FragColor = vec4(colour * shape.r, shape.a);
}`

function atlas() {
  const size = 96
  const canvas = document.createElement('canvas')
  canvas.width = size * PLANE_PATHS.length
  canvas.height = size
  const pen = canvas.getContext('2d')
  PLANE_PATHS.forEach((path, i) => {
    if (!pen) return
    pen.setTransform(1.4, 0, 0, 1.4, size * (i + 0.5), size / 2)
    const shape = new Path2D(path)
    // 밝은 바탕에서도 읽히게 어두운 테두리
    pen.strokeStyle = '#10182c'
    pen.lineWidth = 4
    pen.lineJoin = 'round'
    pen.stroke(shape)
    pen.fillStyle = '#fff'
    pen.fill(shape)
  })
  const texture = new CanvasTexture(canvas)
  texture.minFilter = LinearFilter
  texture.generateMipmaps = false
  return texture
}

export class PlaneSwarm {
  readonly points: Points<BufferGeometry, ShaderMaterial>
  /** 셰이더의 숫자가 뭉개지지 않게 처음 자료의 시각에서 잰 초를 씀 */
  private epoch = 0

  constructor() {
    this.points = new Points(
      new BufferGeometry(),
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: {
          uShapes: { value: null },
          uTime: { value: 0 },
          uView: { value: new Vector2(1, 1) },
          uGrow: { value: 1 },
        },
        transparent: true,
        depthWrite: false,
      }),
    )
    this.points.frustumCulled = false
    this.points.visible = false
  }

  set(list: readonly Plane[] | undefined) {
    this.points.visible = Boolean(list?.length)
    if (!list?.length) return
    const { uniforms } = this.points.material
    uniforms.uShapes.value ??= atlas()
    this.epoch = Math.min(...list.map((plane) => plane.heard))
    const position = new Float32Array(list.length * 3)
    const way = new Float32Array(list.length * 3)
    const move = new Float32Array(list.length * 2)
    const look = new Float32Array(list.length * 3)
    list.forEach((plane, i) => {
      const [x, y, z] = latLonToVector3(plane)
      // 그 자리의 북쪽과 동쪽. 나는 쪽은 둘을 섞은 것
      const [nx, ny, nz] = latLonToVector3({
        lat: plane.lat + 90,
        lon: plane.lon,
      })
      const [ex, ey, ez] = latLonToVector3({ lat: 0, lon: plane.lon + 90 })
      const north = Math.cos(plane.track * DEG)
      const east = Math.sin(plane.track * DEG)
      position.set([x, y, z], i * 3)
      way.set(
        [
          nx * north + ex * east,
          ny * north + ey * east,
          nz * north + ez * east,
        ],
        i * 3,
      )
      move.set(
        [plane.speed / EARTH_M, (plane.heard - this.epoch) / 1000],
        i * 2,
      )
      look.set(
        [10.5 * PLANE_KINDS[plane.kind].size, plane.kind, plane.height / 1000],
        i * 3,
      )
    })
    this.points.geometry.dispose()
    const geometry = new BufferGeometry()
    for (const [name, data, size] of [
      ['position', position, 3],
      ['aWay', way, 3],
      ['aMove', move, 2],
      ['aLook', look, 3],
    ] as const)
      geometry.setAttribute(name, new BufferAttribute(data, size))
    this.points.geometry = geometry
  }

  /** distance: 카메라에서 지구 중심까지. 다가가면 조금 크게 */
  update(time: number, width: number, height: number, distance: number) {
    if (!this.points.visible) return
    const { uniforms } = this.points.material
    uniforms.uTime.value = (time - this.epoch) / 1000
    uniforms.uView.value.set(width, height)
    const near = Math.min(1, Math.max(0, (3.6 - distance) / 2.2))
    uniforms.uGrow.value =
      (1 + near * 1.1) * Math.min(2, window.devicePixelRatio || 1)
  }

  dispose() {
    this.points.material.uniforms.uShapes.value?.dispose()
    this.points.geometry.dispose()
    this.points.material.dispose()
  }
}
