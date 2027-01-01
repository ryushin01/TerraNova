// '지금' 자료를 지구에 그림: 지진·산불은 점, 위성은 실제 높이에서 움직이는 점, 오로라는 극지방의 막.

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  Group,
  LinearFilter,
  Mesh,
  Points,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three'
import { latLonToVector3 } from '@/shared/lib'
import type { LatLon } from '@/shared/lib'
import { satellitePlace } from '../../model/sky'
import type { OrbitRow } from '../../model/sky'
import { GLOBE_VERTEX } from './shaders'

const EARTH_KM = 6371

const DOT_VERTEX = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
varying vec3 vColor;
void main() {
  vColor = aColor;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize;
}`
// uRing이 1이면 가운데 점과 고리(지진), 0이면 빛나는 점(산불·위성)
const DOT_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vColor;
uniform float uRing;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float ring = smoothstep(0.7, 0.8, r) * (1.0 - smoothstep(0.9, 1.0, r)) + (1.0 - smoothstep(0.18, 0.3, r)) + 0.22 * (1.0 - step(0.9, r));
  float glow = (1.0 - smoothstep(0.2, 0.42, r)) + 0.5 * pow(max(0.0, 1.0 - r), 2.0);
  float strength = mix(glow, ring, uRing);
  if (strength < 0.01) discard;
  gl_FragColor = vec4(vColor, min(1.0, strength));
}`

const AURORA_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vNormal;
varying vec3 vEye;
uniform sampler2D uChance;
uniform vec3 uSun;
uniform float uTime;
void main() {
  vec3 n = normalize(vNormal);
  vec2 uv = vec2(atan(-n.z, n.x) / 6.2831853 + 0.5, asin(clamp(n.y, -1.0, 1.0)) / 3.14159265 + 0.5);
  float chance = textureGrad(uChance, uv, vec2(0.001, 0.0), vec2(0.0, 0.001)).r * 2.55;
  float night = 1.0 - smoothstep(-0.25, 0.05, dot(n, uSun));
  float curtain = 0.72 + 0.28 * sin(uv.x * 260.0 + sin(uv.x * 47.0 + uTime * 0.35) * 3.0 + uTime * 0.6);
  float strength = smoothstep(0.03, 0.5, chance) * (0.25 + 0.75 * night) * curtain;
  vec3 color = mix(vec3(0.16, 0.95, 0.55), vec3(0.5, 0.55, 1.0), smoothstep(0.3, 0.9, chance) * 0.5);
  gl_FragColor = vec4(color, strength * 0.75);
}`

export interface Dot extends LatLon {
  size: number
  colour: readonly [number, number, number]
}

const isStation = (row: OrbitRow) => /^ISS \(Z|^CSS \(T/.test(row[0])

function makeDots(ring: boolean) {
  const points = new Points(
    new BufferGeometry(),
    new ShaderMaterial({
      vertexShader: DOT_VERTEX,
      fragmentShader: DOT_FRAGMENT,
      uniforms: { uRing: { value: ring ? 1 : 0 } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  )
  points.frustumCulled = false
  points.visible = false
  return points
}

function fill(
  points: ReturnType<typeof makeDots>,
  list: readonly Dot[],
  radius: number,
  pixel: number,
) {
  const position = new Float32Array(list.length * 3)
  const size = new Float32Array(list.length)
  const colour = new Float32Array(list.length * 3)
  list.forEach((dot, i) => {
    position.set(latLonToVector3(dot, radius), i * 3)
    size[i] = dot.size * pixel
    colour.set(dot.colour, i * 3)
  })
  points.geometry.dispose()
  points.geometry = new BufferGeometry()
  points.geometry.setAttribute('position', new BufferAttribute(position, 3))
  points.geometry.setAttribute('aSize', new BufferAttribute(size, 1))
  points.geometry.setAttribute('aColor', new BufferAttribute(colour, 3))
}

export class LiveLayers {
  readonly group = new Group()
  private readonly quakes = makeDots(true)
  private readonly fires = makeDots(false)
  private readonly satellites = makeDots(false)
  private readonly aurora: Mesh<SphereGeometry, ShaderMaterial>
  private orbits: readonly OrbitRow[] = []

  constructor() {
    this.aurora = new Mesh(
      new SphereGeometry(1.018, 128, 64),
      new ShaderMaterial({
        vertexShader: GLOBE_VERTEX,
        fragmentShader: AURORA_FRAGMENT,
        uniforms: {
          uChance: { value: null },
          uSun: { value: new Vector3() },
          uTime: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    )
    this.aurora.visible = false
    this.group.add(this.quakes, this.fires, this.satellites, this.aurora)
  }

  setQuakes(list: readonly Dot[] | undefined, pixel: number) {
    this.quakes.visible = Boolean(list?.length)
    if (list) fill(this.quakes, list, 1.004, pixel)
  }

  setFires(list: readonly Dot[] | undefined, pixel: number) {
    this.fires.visible = Boolean(list?.length)
    if (list) fill(this.fires, list, 1.003, pixel)
  }

  setSatellites(rows: readonly OrbitRow[] | undefined, pixel: number) {
    this.orbits = rows ?? []
    this.satellites.visible = this.orbits.length > 0
    fill(
      this.satellites,
      this.orbits.map((row): Dot => ({
        lat: 0,
        lon: 0,
        size: isStation(row) ? 15 : 7,
        colour: isStation(row) ? [1, 0.85, 0.45] : [0.75, 0.9, 1],
      })),
      1,
      pixel,
    )
  }

  setAurora(grid: Uint8Array | undefined) {
    this.aurora.visible = Boolean(grid)
    if (!grid) return
    // 텍스처는 아래가 남쪽이라 줄을 뒤집어 올림
    const flipped = new Uint8Array(grid.length)
    for (let row = 0; row < 181; row++)
      flipped.set(grid.subarray(row * 360, row * 360 + 360), (180 - row) * 360)
    const texture = new DataTexture(flipped, 360, 181, RedFormat)
    texture.wrapS = RepeatWrapping
    texture.magFilter = LinearFilter
    texture.minFilter = LinearFilter
    texture.needsUpdate = true
    this.aurora.material.uniforms.uChance.value = texture
  }

  update(time: number, now: number, sun: readonly [number, number, number]) {
    if (this.aurora.visible) {
      this.aurora.material.uniforms.uSun.value.set(...sun)
      this.aurora.material.uniforms.uTime.value = now / 1000
    }
    if (!this.satellites.visible) return
    const position = this.satellites.geometry.getAttribute('position')
    this.orbits.forEach((row, i) => {
      const place = satellitePlace(row, time)
      position.setXYZ(i, ...latLonToVector3(place, 1 + place.height / EARTH_KM))
    })
    position.needsUpdate = true
  }

  dispose() {
    for (const item of [
      this.quakes,
      this.fires,
      this.satellites,
      this.aurora,
    ]) {
      item.geometry.dispose()
      item.material.dispose()
    }
  }
}
