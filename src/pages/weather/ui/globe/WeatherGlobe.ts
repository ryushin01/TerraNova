// 날씨 지구본의 3D 엔진: 지구에 날씨 그림을 입히고, 바람을 흘리고, 이름표의 자리를 알려 줍니다.
// 화면 상태는 React(ui/WeatherPage.tsx)가 들고, 여기에는 바뀐 값만 set()으로 들어옵니다.

import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  LineSegments,
  LinearFilter,
  Mesh,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  RGBAFormat,
  Raycaster,
  Scene,
  ShaderMaterial,
  Sphere,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three'
import type { Texture } from 'three'
import { latLonToVector3, vector3ToLatLon } from '@/shared/lib'
import type { LatLon } from '@/shared/lib'
import { TEXTURES } from '@/shared/config'
import { between, framesFor, hoursAt } from '../../model/data'
import type { FrameInfo, Meta, ModelFrames } from '../../model/data'
import { layerById, stopsOf } from '../../model/layers'
import type { Layer } from '../../model/layers'
import { sunUnder } from '../../model/sky'
import { FlowLines, readField } from './flow'
import type { Focus } from './flow'
import { LiveLayers } from './live'
import { RoadTiles } from './roads'
import { Frames, asField, loadBitmap } from './frames'
import { CloudShell } from './clouds'
import {
  AIR_FRAGMENT,
  GLOBE_FRAGMENT,
  GLOBE_VERTEX,
  LINE_FRAGMENT,
  LINE_VERTEX,
} from './shaders'

export type MapStyle = 'dots' | 'natural' | 'dark'
export type DayNight = 'real' | 'soft' | 'day'

/** React가 넘기는 지금 상태 */
export interface GlobeState {
  time: number
  layer: string
  overlay?: string
  strength: number
  style: MapStyle
  shade: DayNight
  flow: boolean
  flowAll: boolean
  borders: boolean
  lights: boolean
  spin: boolean
  /** 고른 자리가 있으면 그곳이 화면에서 벗어나지 않게 돌지 않음 */
  held: boolean
  /** 가까이 갔을 때 큰길과 철도 */
  roads: boolean
  /** 예보한 구름양을 구름 무늬로 덮음 */
  cover: boolean
  photo?: string
}

interface Callbacks {
  /** 누른 자리(지구 밖이면 없음)와 화면 점 */
  onTap: (place: LatLon | undefined, x: number, y: number) => void
  /** 끝까지 물러남. share는 떠나기까지 남은 만큼(1이면 떠남) */
  onLeave: (share: number) => void
  onMove: () => void
  /** 길을 보일 만큼 다가감. 처음 한 번만 부름 */
  onNear: () => void
}

const DEG = Math.PI / 180
const FOV = 26
/** 카메라와 지구 중심의 거리(지구 반지름 1) */
const NEAR = 1.08
const FAR = 7.5
/** 여기부터 더 물러나면 지구를 떠나기 시작 */
const LEAVE = 7
const AIR = 1.078
const IDLE = 6000

/** 색 막대를 256칸의 띠로. 색 사이와 불투명도를 곧은 선으로 이음 */
const ramp = (layer: Layer): Texture => {
  const stops = stopsOf(layer).map(({ at, alpha, hex }) => ({
    at,
    parts: [0, 2, 4]
      .map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
      .concat(alpha * 255),
  }))
  const size = 256
  const data = new Uint8Array(size * 4)
  for (let i = 0; i < size; i++) {
    const at = i / (size - 1)
    const next = Math.max(
      1,
      stops.findIndex((stop) => stop.at >= at),
    )
    const from = stops[next - 1]
    const to = stops[Math.min(next, stops.length - 1)]
    const share = Math.min(1, (at - from.at) / (to.at - from.at || 1))
    data.set(
      from.parts.map((part, k) => part + (to.parts[k] - part) * share),
      i * 4,
    )
  }
  const texture = new DataTexture(data, size, 1, RGBAFormat)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}
const blank = () => {
  const texture = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  texture.needsUpdate = true
  return texture
}

export class WeatherGlobe {
  /** 이름표가 쓸 카메라 값 */
  readonly camera = new PerspectiveCamera(FOV, 1, 0.01, 60)
  width = 1
  height = 1
  lat = 28
  lon = 127
  distance = 4.16
  private goal = { lat: 28, lon: 127, distance: 4.16 }
  private speed = { lat: 0, lon: 0 }
  private journey?: {
    from: { lat: number; lon: number; distance: number }
    to: { lat: number; lon: number; distance: number }
    started: number
    seconds: number
    peak: number
  }
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly frames: Frames
  /** 고른 다른 예보 모델과 그 그림 */
  private other?: { chosen: ModelFrames; frames: Frames }
  private readonly earth: Mesh<SphereGeometry, ShaderMaterial>
  private readonly air: Mesh<SphereGeometry, ShaderMaterial>
  private readonly flow: FlowLines
  readonly live = new LiveLayers()
  private readonly outlines?: LineSegments<BufferGeometry, ShaderMaterial>
  private roads?: LineSegments<BufferGeometry, ShaderMaterial>
  private tiles?: RoadTiles
  private asked = false
  private readonly cover = new CloudShell(1.011)
  private readonly empty = blank()
  private readonly ramps = new Map<string, Texture>()
  private readonly fields = new WeakMap<Texture, Float32Array>()
  private readonly root: HTMLElement
  private readonly meta: Meta
  private readonly callbacks: Callbacks
  private readonly stopListening: () => void
  private readonly resize: ResizeObserver
  private photoUrl?: string
  private state: GlobeState
  private raf = 0
  private readonly born = performance.now()
  private last = 0
  private touched = performance.now()
  private flowKey = ''
  /** 지금 줄이 흐른 시간(초) */
  private blown = 0
  private dragging = false
  private away = 0
  private disposed = false
  /** 아래에서 창이 올라오면 지구를 위로 비켜 놓음(화면 높이에 대한 비율) */
  private shift = { now: 0.012, goal: 0.012 }

  constructor(
    root: HTMLElement,
    canvas: HTMLCanvasElement,
    meta: Meta,
    base: string,
    lines: ArrayBuffer | undefined,
    state: GlobeState,
    callbacks: Callbacks,
  ) {
    this.root = root
    this.meta = meta
    this.state = state
    this.callbacks = callbacks
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      // 사진으로 저장할 때 방금 그린 그림을 읽을 수 있게
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setClearColor(0x02040a)
    this.frames = new Frames(base, () => {})
    const empty = this.empty
    this.earth = new Mesh(
      new SphereGeometry(1, 192, 96),
      new ShaderMaterial({
        vertexShader: GLOBE_VERTEX,
        fragmentShader: GLOBE_FRAGMENT,
        uniforms: {
          uA: { value: empty },
          uB: { value: empty },
          uRamp: { value: empty },
          uOverA: { value: empty },
          uOverB: { value: empty },
          uOverRamp: { value: empty },
          uLand: { value: empty },
          uNight: { value: empty },
          uPhoto: { value: empty },
          uCurve: { value: new Vector4(0, 1, 1, 0) },
          uRange: { value: new Vector2(0, 1) },
          uFade: { value: new Vector2(0, 0) },
          uOverCurve: { value: new Vector4(0, 1, 1, 0) },
          uOverRange: { value: new Vector2(0, 1) },
          uOverFade: { value: new Vector2(0, 1) },
          uShare: { value: 0 },
          uMode: { value: 0 },
          uOn: { value: 0 },
          uOverShare: { value: 0 },
          uOver: { value: 0 },
          uStrength: { value: 0.63 },
          uContour: { value: 0 },
          uPhotoOn: { value: 0 },
          uStyle: { value: 0 },
          uShade: { value: 0.5 },
          uLights: { value: 1 },
          uDots: { value: 1 },
          uSun: { value: new Vector3(1, 0, 0) },
          uView: { value: new Vector3(0, 0, 1) },
        },
      }),
    )
    this.air = new Mesh(
      new SphereGeometry(AIR, 128, 64),
      new ShaderMaterial({
        vertexShader: GLOBE_VERTEX,
        fragmentShader: AIR_FRAGMENT,
        side: BackSide,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uSun: { value: new Vector3(1, 0, 0) },
          uView: { value: new Vector3(0, 0, 1) },
          uEdge: { value: Math.sqrt(1 - 1 / AIR ** 2) },
        },
      }),
    )
    // 휴대폰은 알갱이를 줄여 배터리와 발열을 아낌
    this.flow = new FlowLines(root.clientWidth < 768 ? 1800 : 5600)
    this.flow.lines.visible = false
    this.scene.add(
      this.stars(),
      this.air,
      this.earth,
      this.flow.lines,
      this.live.group,
      this.cover.mesh,
    )
    if (lines) {
      this.outlines = this.coast(lines)
      this.scene.add(this.outlines)
    }
    this.loadGround()
    this.stopListening = this.listen()
    this.resize = new ResizeObserver(() => this.fit())
    this.resize.observe(root)
    this.fit()
    this.set(state)
    this.raf = requestAnimationFrame(this.tick)
  }

  set(state: GlobeState) {
    this.state = state
    // 큰 사진이라 그 층을 골랐을 때만 받음
    if (
      state.layer === 'photo' &&
      state.photo &&
      state.photo !== this.photoUrl
    ) {
      this.photoUrl = state.photo
      void loadBitmap(state.photo)
        .then((image) => {
          this.earth.material.uniforms.uPhoto.value = asField(image)
        })
        .catch(() => (this.photoUrl = undefined))
    }
  }

  /** 아래가 가려진 만큼 지구를 올림 */
  setShift(share: number) {
    this.shift.goal = share
  }

  /** 그곳으로 날아감: 멀면 한 번 물러났다가 다가감 */
  flyTo(place: LatLon, distance?: number) {
    this.touched = performance.now()
    const to = {
      lat: Math.max(-82, Math.min(82, place.lat)),
      lon: this.lon + wrap(place.lon - this.lon),
      distance: distance ?? Math.min(this.goal.distance, 2.15),
    }
    const gap = Math.hypot(to.lat - this.lat, to.lon - this.lon)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      Object.assign(this, to)
      this.goal = to
      return
    }
    this.journey = {
      from: { lat: this.lat, lon: this.lon, distance: this.distance },
      to,
      started: performance.now(),
      seconds: Math.min(3.2, 1.1 + gap / 70),
      peak: Math.min(1.6, gap / 90),
    }
    this.goal = { ...to }
  }

  /** 우주에서 돌아왔을 때: 멀리서 지금 볼 자리로 다가옴 */
  approach() {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      this.distance = FAR * 2.4
  }

  /** 떠나지 못하면 보기 좋은 거리로 되돌아옴 */
  comeBack() {
    this.away = 0
    this.goal.distance = 4.16
  }

  /** 다가갔을 때만 받는 큰길·철도 */
  addRoads(lines: ArrayBuffer) {
    if (this.disposed) return
    this.roads = this.coast(lines)
    this.scene.add(this.roads)
    this.tiles = new RoadTiles(this.roads.material)
    this.scene.add(this.tiles.group)
  }

  /** 땅과 고른 층의 첫 그림까지 입혀져 보여 줄 만한지. 그림이 끊겨도 4초 뒤에는 보임 */
  get ready() {
    const { uniforms } = this.earth.material
    return (
      performance.now() - this.born > 4000 ||
      (uniforms.uLand.value !== this.empty &&
        (uniforms.uOn.value === 1 || !layerById(this.state.layer).source))
    )
  }

  turn(lat: number, lon: number) {
    this.journey = undefined
    this.touched = performance.now()
    this.goal.lat = Math.max(-82, Math.min(82, this.goal.lat + lat))
    this.goal.lon += lon
  }

  zoom(by: number) {
    this.journey = undefined
    this.touched = performance.now()
    // 지구 겉면까지의 높이를 배로 늘리고 줄여야 가까이서도 고르게 느껴짐
    const height = (this.goal.distance - 1) * Math.exp(by)
    this.goal.distance = Math.max(NEAR, Math.min(FAR, height + 1))
    if (this.goal.distance > LEAVE && by > 0) this.away += by
    if (by < 0) this.away = 0
    this.callbacks.onLeave(Math.min(1, this.away / 1.2))
  }

  /** 화면 점 → 지구 위의 자리. 지구 밖이면 undefined */
  placeAt(clientX: number, clientY: number): LatLon | undefined {
    const box = this.root.getBoundingClientRect()
    const ray = new Raycaster()
    ray.setFromCamera(
      new Vector2(
        ((clientX - box.left) / this.width) * 2 - 1,
        1 - ((clientY - box.top) / this.height) * 2,
      ),
      this.camera,
    )
    const hit = ray.ray.intersectSphere(
      new Sphere(new Vector3(), 1),
      new Vector3(),
    )
    return hit ? vector3ToLatLon([hit.x, hit.y, hit.z]) : undefined
  }

  /** 지구 위의 자리 → 화면 픽셀. 뒤편이면 undefined */
  screenOf(place: LatLon, radius = 1): [number, number, number] | undefined {
    const [x, y, z] = latLonToVector3(place, radius)
    const eye = this.camera.position
    const facing = x * (eye.x - x) + y * (eye.y - y) + z * (eye.z - z)
    // 높이 뜬 것(위성)은 지구 가장자리 너머에서도 보임
    if (radius > 1.01 ? this.hidden(x, y, z) : facing < 0.02) return undefined
    const point = new Vector3(x, y, z).project(this.camera)
    return [
      ((point.x + 1) / 2) * this.width,
      ((1 - point.y) / 2) * this.height,
      radius > 1.01 ? 1 : Math.min(1, facing * 4),
    ]
  }

  /** 카메라에서 그 점까지의 곧은 선이 지구에 막히는지 */
  private hidden(x: number, y: number, z: number) {
    const eye = this.camera.position
    const way = new Vector3(x - eye.x, y - eye.y, z - eye.z)
    const far = way.length()
    way.divideScalar(far)
    const near = -eye.dot(way)
    return near > 0 && near < far && eye.lengthSq() - near * near < 1
  }

  photo(): Promise<Blob | null> {
    this.draw(0)
    return new Promise((resolve) =>
      this.renderer.domElement.toBlob(resolve, 'image/png'),
    )
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.resize.disconnect()
    this.stopListening()
    this.frames.dispose()
    this.other?.frames.dispose()
    this.flow.dispose()
    this.live.dispose()
    this.cover.dispose()
    this.tiles?.dispose()
    for (const lines of [this.outlines, this.roads]) {
      lines?.geometry.dispose()
      lines?.material.dispose()
    }
    for (const texture of this.ramps.values()) texture.dispose()
    this.renderer.dispose()
  }

  // ── 만들기 ──

  private loadGround() {
    const { uniforms } = this.earth.material
    for (const [name, url] of [
      ['uLand', TEXTURES.elevation],
      ['uNight', TEXTURES.lights],
    ] as const)
      void loadBitmap(url)
        .then((image) => {
          if (!this.disposed) uniforms[name].value = asField(image)
        })
        .catch(() => {})
  }

  private stars() {
    const count = 900
    const position = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const y = Math.random() * 2 - 1
      const turn = Math.random() * Math.PI * 2
      const flat = Math.sqrt(1 - y * y)
      position.set(
        [Math.cos(turn) * flat * 40, y * 40, Math.sin(turn) * flat * 40],
        i * 3,
      )
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(position, 3))
    return new Points(
      geometry,
      new PointsMaterial({
        color: 0xbfd0ee,
        size: 1.4,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    )
  }

  /** lines.bin: [종류, 점 수, 경도·위도…]를 선분으로 */
  private coast(buffer: ArrayBuffer) {
    const data = new Int16Array(buffer)
    const position: number[] = []
    const kinds: number[] = []
    for (let at = 0; at < data.length;) {
      const kind = data[at]
      const count = data[at + 1]
      at += 2
      for (let i = 0; i < count; i++) {
        const point = latLonToVector3(
          {
            lon: (data[at + i * 2] / 32767) * 180,
            lat: (data[at + i * 2 + 1] / 32767) * 180,
          },
          1.0015,
        )
        // 가운데 점은 앞 선분의 끝이자 다음 선분의 처음
        for (let k = 0; k < (i > 0 && i < count - 1 ? 2 : 1); k++) {
          position.push(...point)
          kinds.push(kind)
        }
      }
      at += count * 2
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array(position), 3),
    )
    geometry.setAttribute(
      'aKind',
      new BufferAttribute(new Float32Array(kinds), 1),
    )
    const lines = new LineSegments(
      geometry,
      new ShaderMaterial({
        vertexShader: LINE_VERTEX,
        fragmentShader: LINE_FRAGMENT,
        uniforms: {
          uBorders: { value: 1 },
          uClose: { value: 0 },
          uNear: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
      }),
    )
    lines.frustumCulled = false
    return lines
  }

  // ── 그리기 ──

  private fit() {
    this.width = Math.max(1, this.root.clientWidth)
    this.height = Math.max(1, this.root.clientHeight)
    this.camera.aspect = this.width / this.height
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    this.renderer.setSize(this.width, this.height, false)
  }

  private readonly tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick)
    const seconds = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0
    this.last = now
    this.move(now, seconds)
    this.draw(seconds)
    this.callbacks.onMove()
  }

  private move(now: number, seconds: number) {
    const trip = this.journey
    if (trip) {
      const raw = Math.min(1, (now - trip.started) / 1000 / trip.seconds)
      const at = raw * raw * (3 - 2 * raw)
      this.lat = trip.from.lat + (trip.to.lat - trip.from.lat) * at
      this.lon = trip.from.lon + (trip.to.lon - trip.from.lon) * at
      this.distance =
        trip.from.distance +
        (trip.to.distance - trip.from.distance) * at +
        Math.sin(raw * Math.PI) * trip.peak
      if (raw === 1) this.journey = undefined
    } else {
      if (!this.dragging) {
        // 놓은 뒤에는 미끄러지다 멈춤
        this.goal.lon += this.speed.lon * seconds
        this.goal.lat = Math.max(
          -82,
          Math.min(82, this.goal.lat + this.speed.lat * seconds),
        )
        const keep = Math.exp(-3.2 * seconds)
        this.speed.lon *= keep
        this.speed.lat *= keep
        if (
          this.state.spin &&
          !this.state.held &&
          !this.live.still &&
          now - this.touched > IDLE
        )
          this.goal.lon += 1.6 * seconds
      }
      const ease = 1 - Math.exp(-11 * seconds)
      this.lat += (this.goal.lat - this.lat) * ease
      this.lon += (this.goal.lon - this.lon) * ease
      this.distance += (this.goal.distance - this.distance) * ease
    }
    this.shift.now +=
      (this.shift.goal - this.shift.now) * (1 - Math.exp(-7 * seconds))
    const [x, y, z] = latLonToVector3(
      { lat: this.lat, lon: this.lon },
      this.distance,
    )
    this.camera.position.set(x, y, z)
    this.camera.lookAt(0, 0, 0)
    this.camera.setViewOffset(
      this.width,
      this.height,
      0,
      this.shift.now * this.height,
      this.width,
      this.height,
    )
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
  }

  private pace() {
    return 0.0036 * Math.min(1.3, (this.distance - 1) / 3.05)
  }

  /** 보고 있는 가운데(도)와 화면에 드는 반지름(라디안) */
  private seen() {
    return { lat: this.lat, lon: this.lon, reach: this.focus().reach }
  }

  private focus(): Focus {
    // 화면에 드는 지구의 반지름(라디안)
    const reach = Math.min(
      1.5,
      (this.distance - 1) *
        Math.tan((FOV * DEG) / 2) *
        1.25 *
        Math.max(1, this.width / this.height),
    )
    return { lat: this.lat * DEG, lon: this.lon * DEG, reach }
  }

  /** 예보 모델을 바꿈. undefined면 ECMWF */
  setModel(chosen: ModelFrames | undefined) {
    if (this.other?.chosen === chosen) return
    this.other?.frames.dispose()
    this.other = chosen && {
      chosen,
      frames: new Frames(chosen.base, () => {}),
    }
  }

  private rampOf(layer: Layer) {
    let texture = this.ramps.get(layer.id)
    if (!texture) {
      texture = ramp(layer)
      this.ramps.set(layer.id, texture)
    }
    return texture
  }

  /** 층의 지금 시각 앞뒤 두 장. 아직 못 받았으면 undefined */
  private pair(source: string) {
    const hours = hoursAt(this.meta, this.state.time)
    const { model, info } = framesFor(
      this.meta,
      this.other?.chosen,
      source,
      hours,
    )
    if (!info) return undefined
    const frames =
      this.other && model === this.other.chosen.id
        ? this.other.frames
        : this.frames
    const moment = between(info.steps, hours)
    const from = frames.get(source, moment.from)
    const to = frames.get(source, moment.to)
    // 재생이 끊기지 않게 다음 한 장을 미리 받음
    const next = info.steps.at(info.steps.indexOf(moment.to) + 1)
    if (next !== undefined) frames.get(source, next)
    const any = from ?? to
    if (!any) return undefined
    return { info, from: from ?? any, to: to ?? any, share: moment.share }
  }

  private draw(seconds: number) {
    const { state } = this
    const { uniforms } = this.earth.material
    const layer = layerById(state.layer)
    const sun = latLonToVector3(sunUnder(state.time))
    const view = this.camera.position
    for (const material of [this.earth.material, this.air.material]) {
      material.uniforms.uSun.value.set(...sun)
      material.uniforms.uView.value.copy(view).normalize()
    }
    const pair = layer.source ? this.pair(layer.source) : undefined
    // 새 층을 받는 동안에는 앞의 층을 그대로 둠(깜박이지 않게)
    if (pair) {
      const { info } = pair
      uniforms.uA.value = pair.from
      uniforms.uB.value = pair.to
      uniforms.uShare.value = pair.share
      uniforms.uRamp.value = this.rampOf(layer)
      uniforms.uCurve.value.set(info.low, info.high, info.curve, 0)
      uniforms.uRange.value.set(layer.low, layer.high)
      uniforms.uFade.value.set(...(layer.fade ?? [0, 0]))
      uniforms.uMode.value = info.vector ? 1 : info.fine ? 2 : 0
      uniforms.uContour.value = layer.contour ?? 0
      uniforms.uOn.value = 1
      uniforms.uStrength.value = layer.fade
        ? Math.min(1, state.strength + 0.25)
        : state.strength
    } else if (!layer.source) uniforms.uOn.value = 0
    const over = state.overlay ? layerById(state.overlay) : undefined
    const top = over?.source ? this.pair(over.source) : undefined
    uniforms.uOver.value = top && over ? 1 : 0
    if (top && over) {
      uniforms.uOverA.value = top.from
      uniforms.uOverB.value = top.to
      uniforms.uOverShare.value = top.share
      uniforms.uOverRamp.value = this.rampOf(over)
      uniforms.uOverCurve.value.set(
        top.info.low,
        top.info.high,
        top.info.curve,
        0,
      )
      uniforms.uOverRange.value.set(over.low, over.high)
      uniforms.uOverFade.value.set(...(over.fade ?? [0, 0]))
    }
    uniforms.uPhotoOn.value = layer.id === 'photo' && this.photoUrl ? 1 : 0
    uniforms.uStyle.value = ['dots', 'natural', 'dark'].indexOf(state.style)
    uniforms.uShade.value = { real: 1, soft: 0.5, day: 0 }[state.shade]
    uniforms.uLights.value = state.lights ? 1 : 0
    // 지구 겉면까지 0.9배 안으로 들어오면 주 경계와 길이 차츰 나타남
    const near = Math.min(1, Math.max(0, (2.3 - this.distance) / 0.5))
    const close = Math.min(1, Math.max(0, 3.2 - this.distance))
    // 다가가면 점무늬는 옅게 해 해안선과 국경이 읽히게 함
    uniforms.uDots.value = state.style === 'dots' ? 1 - close * 0.7 : 0
    for (const lines of [this.outlines, this.roads]) {
      if (!lines) continue
      lines.material.uniforms.uBorders.value = state.borders ? 1 : 0
      lines.material.uniforms.uNear.value = near
      lines.material.uniforms.uClose.value = close
    }
    if (this.roads) {
      this.tiles?.update(this.last, state.roads && near > 0, this.seen())
      this.roads.visible = state.roads && near > 0 && !this.tiles?.ready
    } else if (near > 0 && state.roads && !this.asked) {
      this.asked = true
      this.callbacks.onNear()
    }
    const cover = state.cover ? this.pair('cloud') : undefined
    this.cover.show(cover, sun)
    if (state.cover) this.cover.loadPattern(TEXTURES.clouds)
    this.blow(layer, seconds)
    this.live.update(state.time, this.last, sun, {
      ...this.seen(),
      distance: this.distance,
      width: this.width,
      height: this.height,
    })
    this.renderer.render(this.scene, this.camera)
  }

  private blow(layer: Layer, seconds: number) {
    const source = layer.flow ?? (this.state.flowAll ? 'wind' : undefined)
    const pair = this.state.flow && source ? this.pair(source) : undefined
    this.flow.lines.visible = Boolean(pair)
    if (!pair || !seconds) return
    const from = this.fieldOf(pair.from, pair.info)
    const to = this.fieldOf(pair.to, pair.info)
    if (!from || !to) return
    const focus = this.focus()
    // 움직임 줄이기: 줄이 다 자랄 만큼만 흘리고 멈춤. 층이나 시각을 바꾸면 다시 그림
    const key = this.live.still
      ? `${source}${this.state.time}${this.distance.toFixed(1)}`
      : (source ?? '')
    if (this.live.still && this.flowKey === key && this.blown > 2) return
    this.blown = this.flowKey === key ? this.blown + seconds : 0
    if (this.flowKey !== key) {
      this.flowKey = key
      this.flow.reset(focus)
    }
    // 높은 하늘의 바람은 빨라서 눈에 비슷하게 흐르도록 늦춤
    const scale = source === 'jet' || source === 'vortex' ? 0.45 : 1
    this.flow.step(seconds, from, to, pair.share, this.pace() * scale, focus)
  }

  private fieldOf(texture: Texture, info: FrameInfo) {
    let field = this.fields.get(texture)
    if (!field) {
      field = readField(texture, info.low, info.high)
      if (field) this.fields.set(texture, field)
    }
    return field
  }

  // ── 손·마우스·휠 ──

  private listen() {
    const { root } = this
    const fingers = new Map<number, { x: number; y: number }>()
    let press: { x: number; y: number; at: number } | undefined
    let moved = 0
    const onUi = (event: Event) =>
      event.target instanceof Element &&
      event.target.closest('[data-ui]') !== null
    /** 1픽셀이 지구 위의 몇 도인지 */
    const grain = () =>
      ((2 * (this.distance - 1) * Math.tan((FOV * DEG) / 2)) /
        this.height /
        DEG) *
      (this.distance > 2 ? 1 + (this.distance - 2) * 0.12 : 1)
    const down = (event: PointerEvent) => {
      if (onUi(event) || (event.pointerType === 'mouse' && event.button > 0))
        return
      root.setPointerCapture(event.pointerId)
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      press =
        fingers.size === 1
          ? { x: event.clientX, y: event.clientY, at: performance.now() }
          : undefined
      this.dragging = true
      this.journey = undefined
      this.goal = { lat: this.lat, lon: this.lon, distance: this.distance }
      this.speed = { lat: 0, lon: 0 }
      this.touched = performance.now()
    }
    const move = (event: PointerEvent) => {
      const before = fingers.get(event.pointerId)
      if (!before) return
      const spread = () => {
        const [a, b] = [...fingers.values()]
        return fingers.size === 2 ? Math.hypot(a.x - b.x, a.y - b.y) : 0
      }
      const was = spread()
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (fingers.size === 2) {
        const is = spread()
        if (was && is) this.zoom(Math.log(was / is) * 1.5)
        return
      }
      const scale = grain()
      const lon =
        (-(event.clientX - before.x) * scale) /
        Math.max(0.25, Math.cos(this.lat * DEG))
      const lat = (event.clientY - before.y) * scale
      const now = performance.now()
      const span = Math.max(8, now - moved) / 1000
      moved = now
      this.speed = {
        lat: this.speed.lat * 0.6 + (lat / span) * 0.4,
        lon: this.speed.lon * 0.6 + (lon / span) * 0.4,
      }
      this.turn(lat, lon)
    }
    const up = (event: PointerEvent) => {
      if (!fingers.delete(event.pointerId)) return
      this.dragging = fingers.size > 0
      const now = performance.now()
      // 멈췄다가 놓으면 미끄러지지 않음
      if (now - moved > 90) this.speed = { lat: 0, lon: 0 }
      const tap =
        press &&
        event.type === 'pointerup' &&
        Math.hypot(event.clientX - press.x, event.clientY - press.y) < 6 &&
        now - press.at < 450
      press = undefined
      if (!tap) return
      const place = this.placeAt(event.clientX, event.clientY)
      const box = root.getBoundingClientRect()
      this.callbacks.onTap(
        place,
        event.clientX - box.left,
        event.clientY - box.top,
      )
    }
    const wheel = (event: WheelEvent) => {
      if (onUi(event)) return
      event.preventDefault()
      const delta = event.deltaY * (event.deltaMode === 1 ? 33 : 1)
      this.zoom(Math.max(-0.5, Math.min(0.5, delta * 0.0016)))
    }
    root.addEventListener('pointerdown', down)
    root.addEventListener('pointermove', move)
    root.addEventListener('pointerup', up)
    root.addEventListener('pointercancel', up)
    root.addEventListener('wheel', wheel, { passive: false })
    return () => {
      root.removeEventListener('pointerdown', down)
      root.removeEventListener('pointermove', move)
      root.removeEventListener('pointerup', up)
      root.removeEventListener('pointercancel', up)
      root.removeEventListener('wheel', wheel)
    }
  }
}

/** 경도 차이를 −180~180도로 */
const wrap = (degree: number) => ((((degree + 180) % 360) + 360) % 360) - 180
