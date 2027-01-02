// '지금' 자료를 지구에 그림: 지진·산불·번개·웹캠은 점, 위성은 실제 높이에서 움직이는 점, 오로라는 극지방의 막.
// 비행기·특보·비 레이더는 따로 둔 파일(planes·alerts·radar)이 그립니다.

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  Group,
  LineBasicMaterial,
  LineSegments,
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
import type { Cam, Spark } from '../../model/now'
import { AlertAreas } from './alerts'
import { CloudShell } from './clouds'
import { PlaneSwarm } from './planes'
import { RadarShell } from './radar'
import { GLOBE_VERTEX } from './shaders'

const EARTH_KM = 6371

const DOT_VERTEX = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
varying vec3 vColor;
uniform float uBlink;
uniform float uTime;
void main() {
  // 번개는 저마다 다른 때에 짧게 번쩍임
  float beat = fract(uTime * 0.45 + fract(sin(dot(position, vec3(127.1, 311.7, 74.7))) * 43758.5453));
  vColor = aColor * mix(1.0, 0.35 + 1.5 * exp(-beat * 7.0), uBlink);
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

/** 땅 위에 그리는 선(태풍의 길, 내가 올린 층) */
export interface Way {
  points: readonly LatLon[]
  colour: readonly [number, number, number]
  /** 점선(예보) */
  dashed?: boolean
}

/** 곧은 선이 지구 속으로 파고들지 않게 2도마다 나눔 */
function along(from: LatLon, to: LatLon) {
  const a = new Vector3(...latLonToVector3(from, 1.006))
  const b = new Vector3(...latLonToVector3(to, 1.006))
  const count = Math.max(1, Math.ceil((a.angleTo(b) * 180) / Math.PI / 2))
  return Array.from({ length: count + 1 }, (_, i) =>
    a
      .clone()
      .lerp(b, i / count)
      .setLength(1.006),
  )
}

const isStation = (row: OrbitRow) => /^ISS \(Z|^CSS \(T/.test(row[0])

function makeDots(ring: boolean) {
  const points = new Points(
    new BufferGeometry(),
    new ShaderMaterial({
      vertexShader: DOT_VERTEX,
      fragmentShader: DOT_FRAGMENT,
      uniforms: {
        uRing: { value: ring ? 1 : 0 },
        uBlink: { value: 0 },
        uTime: { value: 0 },
      },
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
  private readonly marks = makeDots(false)
  private readonly swarm = makeDots(false)
  private readonly sparks = makeDots(false)
  private readonly cams = makeDots(true)
  readonly planes = new PlaneSwarm()
  readonly alerts = new AlertAreas()
  readonly radar = new RadarShell()
  private readonly ways = new LineSegments(
    new BufferGeometry(),
    new LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    }),
  )
  readonly clouds = new CloudShell(1.013)
  private orbits: readonly OrbitRow[] = []
  private crowd: readonly OrbitRow[] = []
  private turn = 0
  private started = 0
  /** 움직임 줄이기면 위성 구름을 가장 새 장에 세워 둠 */
  still = false
  /** 지금 보이는 위성 구름의 차례 */
  shown?: number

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
    this.ways.frustumCulled = false
    this.sparks.material.uniforms.uBlink.value = 1
    this.group.add(
      this.alerts.group,
      this.radar.mesh,
      this.clouds.mesh,
      this.ways,
      this.quakes,
      this.fires,
      this.marks,
      this.swarm,
      this.sparks,
      this.cams,
      this.planes.points,
      this.satellites,
      this.aurora,
    )
  }

  setQuakes(list: readonly Dot[] | undefined, pixel: number) {
    this.quakes.visible = Boolean(list?.length)
    if (list) fill(this.quakes, list, 1.004, pixel)
  }

  setFires(list: readonly Dot[] | undefined, pixel: number) {
    this.fires.visible = Boolean(list?.length)
    if (list) fill(this.fires, list, 1.003, pixel)
  }

  setSparks(list: readonly Spark[] | undefined, pixel: number) {
    this.sparks.visible = Boolean(list?.length)
    if (!list) return
    fill(
      this.sparks,
      list.map((spark) => ({
        ...spark,
        size: 8 + spark.strength * 8,
        colour: [1, 0.95 - spark.strength * 0.3, 0.45],
      })),
      1.008,
      pixel,
    )
  }

  setCams(list: readonly Cam[] | undefined, pixel: number) {
    this.cams.visible = Boolean(list?.length)
    if (!list) return
    fill(
      this.cams,
      list.map((cam) => ({ ...cam, size: 11, colour: [1, 0.62, 0.36] })),
      1.005,
      pixel,
    )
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

  /** 수천 기의 스타링크. 한 프레임에 여덟 몫 가운데 하나씩만 옮김 */
  setSwarm(rows: readonly OrbitRow[] | undefined, pixel: number) {
    this.crowd = rows ?? []
    this.swarm.visible = this.crowd.length > 0
    const now = Date.now()
    fill(
      this.swarm,
      this.crowd.map((row): Dot => ({
        ...satellitePlace(row, now),
        size: 3.4,
        colour: [0.5, 0.68, 0.95],
      })),
      1 + 550 / EARTH_KM,
      pixel,
    )
  }

  /** 내가 올린 점과 선, 태풍의 길 */
  setOwn(dots: readonly Dot[], ways: readonly Way[], pixel: number) {
    this.marks.visible = dots.length > 0
    fill(this.marks, dots, 1.006, pixel)
    const position: number[] = []
    const colour: number[] = []
    for (const way of ways) {
      const points = way.points
        .slice(1)
        .flatMap((point, i) => along(way.points[i], point))
      for (let i = 0; i + 1 < points.length; i += way.dashed ? 2 : 1) {
        position.push(...points[i].toArray(), ...points[i + 1].toArray())
        colour.push(...way.colour, ...way.colour)
      }
    }
    this.ways.visible = position.length > 0
    this.ways.geometry.dispose()
    this.ways.geometry = new BufferGeometry()
    this.ways.geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array(position), 3),
    )
    this.ways.geometry.setAttribute(
      'color',
      new BufferAttribute(new Float32Array(colour), 3),
    )
  }

  setClouds(urls: readonly string[] | undefined) {
    this.started = 0
    return this.clouds.film(urls)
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

  update(
    time: number,
    now: number,
    sun: readonly [number, number, number],
    view: {
      lat: number
      lon: number
      reach: number
      distance: number
      width: number
      height: number
    },
  ) {
    // 비행기·번개·레이더는 예보 시각과 상관없이 늘 지금
    this.planes.update(Date.now(), view.width, view.height, view.distance)
    this.radar.update(now, view, this.still)
    if (this.sparks.visible && !this.still)
      this.sparks.material.uniforms.uTime.value = now / 1000
    if (this.aurora.visible) {
      this.aurora.material.uniforms.uSun.value.set(...sun)
      this.aurora.material.uniforms.uTime.value = now / 1000
    }
    if (this.clouds.mesh.visible) this.started ||= now
    this.shown = this.clouds.play((now - this.started) / 1000, sun, this.still)
    if (this.swarm.visible) {
      const spots = this.swarm.geometry.getAttribute('position')
      for (let i = this.turn; i < this.crowd.length; i += 8) {
        const place = satellitePlace(this.crowd[i], time)
        spots.setXYZ(i, ...latLonToVector3(place, 1 + place.height / EARTH_KM))
      }
      this.turn = (this.turn + 1) % 8
      spots.needsUpdate = true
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
      this.marks,
      this.swarm,
      this.ways,
      this.sparks,
      this.cams,
    ]) {
      item.geometry.dispose()
      item.material.dispose()
    }
    this.clouds.dispose()
    this.planes.dispose()
    this.alerts.dispose()
    this.radar.dispose()
  }
}
