// 기상 특보의 구역: 면은 세계를 네모로 편 그림 한 장에 칠해 지구에 입히고, 테두리는 다가가도 또렷하게 선으로 그립니다.

import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Group,
  LineBasicMaterial,
  LineSegments,
  LinearFilter,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
} from 'three'
import { latLonToVector3 } from '@/shared/lib'
import { LEVELS } from '../../model/now'
import type { Alert } from '../../model/now'
import { GLOBE_VERTEX } from './shaders'

const FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vNormal;
varying vec3 vEye;
uniform sampler2D uSheet;
void main() {
  vec3 n = normalize(vNormal);
  vec2 uv = vec2(atan(-n.z, n.x) / 6.2831853 + 0.5, asin(clamp(n.y, -1.0, 1.0)) / 3.14159265 + 0.5);
  vec4 colour = textureGrad(uSheet, uv, vec2(0.0), vec2(0.0));
  if (colour.a < 0.02) discard;
  gl_FragColor = vec4(colour.rgb / max(colour.a, 0.01), colour.a);
}`
const WIDTH = 4096
const SCALE = WIDTH / 360

export class AlertAreas {
  readonly group = new Group()
  private readonly sheet: Mesh<SphereGeometry, ShaderMaterial>
  private readonly lines = new LineSegments(
    new BufferGeometry(),
    new LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    }),
  )

  constructor() {
    this.sheet = new Mesh(
      new SphereGeometry(1.0022, 192, 96),
      new ShaderMaterial({
        vertexShader: GLOBE_VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: { uSheet: { value: null } },
        transparent: true,
        depthWrite: false,
      }),
    )
    this.lines.frustumCulled = false
    this.group.visible = false
    this.group.add(this.sheet, this.lines)
  }

  set(list: readonly Alert[] | undefined) {
    this.group.visible = Boolean(list?.length)
    const { uniforms } = this.sheet.material
    uniforms.uSheet.value?.dispose()
    uniforms.uSheet.value = null
    this.lines.geometry.dispose()
    this.lines.geometry = new BufferGeometry()
    if (!list?.length) return
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH
    canvas.height = WIDTH / 2
    const pen = canvas.getContext('2d')
    const position: number[] = []
    const colour: number[] = []
    // 같은 구역에 여러 특보가 걸리면 가장 센 색 하나만(겹쳐 칠해 짙어지지 않게)
    const areas = new Map(
      [...list]
        .sort((a, b) => a.level - b.level)
        .map(({ rings, level }) => [rings, level]),
    )
    for (const [rings, level] of areas) {
      const { colour: hex } = LEVELS[level - 1]
      const rgb = [1, 3, 5].map(
        (i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255,
      )
      pen?.beginPath()
      for (const ring of rings) {
        for (let i = 0; i < ring.length; i += 2) {
          const x = (ring[i] + 180) * SCALE
          const y = (90 - ring[i + 1]) * SCALE
          if (i) pen?.lineTo(x, y)
          else pen?.moveTo(x, y)
        }
        pen?.closePath()
        for (let i = 0; i + 3 < ring.length; i += 2) {
          // 날짜 변경선을 가로지르는 이음은 긋지 않음
          if (Math.abs(ring[i] - ring[i + 2]) > 180) continue
          const steps = Math.ceil(
            Math.hypot(ring[i] - ring[i + 2], ring[i + 1] - ring[i + 3]) / 2,
          )
          for (let k = 0; k < steps; k++)
            for (const share of [k / steps, (k + 1) / steps]) {
              position.push(
                ...latLonToVector3(
                  {
                    lon: ring[i] + (ring[i + 2] - ring[i]) * share,
                    lat: ring[i + 1] + (ring[i + 3] - ring[i + 1]) * share,
                  },
                  1.0026,
                ),
              )
              colour.push(...rgb)
            }
        }
      }
      if (!pen) continue
      // 아래에 먼저 칠한 약한 색을 지우고 덮음
      pen.globalCompositeOperation = 'destination-out'
      pen.fillStyle = '#000'
      pen.fill('evenodd')
      pen.globalCompositeOperation = 'source-over'
      pen.globalAlpha = 0.42
      pen.fillStyle = hex
      pen.fill('evenodd')
      pen.globalAlpha = 1
    }
    const texture = new CanvasTexture(canvas)
    texture.minFilter = LinearFilter
    texture.generateMipmaps = false
    texture.premultiplyAlpha = true
    uniforms.uSheet.value = texture
    this.lines.geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array(position), 3),
    )
    this.lines.geometry.setAttribute(
      'color',
      new BufferAttribute(new Float32Array(colour), 3),
    )
  }

  dispose() {
    this.sheet.material.uniforms.uSheet.value?.dispose()
    for (const one of [this.sheet, this.lines]) {
      one.geometry.dispose()
      one.material.dispose()
    }
  }
}
