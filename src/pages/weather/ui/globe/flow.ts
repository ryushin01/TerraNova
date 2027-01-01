// 바람·해류를 따라 흐르는 줄. 알갱이마다 지나온 자리를 기억해 꼬리로 그립니다.

import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  LineSegments,
  ShaderMaterial,
} from 'three'
import type { Texture } from 'three'
import { FLOW_FRAGMENT, FLOW_VERTEX } from './shaders'

const WIDTH = 720
const HEIGHT = 360
/** 꼬리의 마디 수 */
const TAIL = 26
/** 마디 사이의 시간(초). 꼬리 전체가 1.7초쯤 */
const NODE = 0.065

/** 위아래로 나뉜 그림에서 두 성분의 격자를 꺼냄 */
export function readField(
  texture: Texture,
  low: number,
  high: number,
): Float32Array | undefined {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT * 2
  const context = canvas.getContext('2d', { willReadFrequently: true })
  const image: unknown = texture.image
  if (!context || !(image instanceof ImageBitmap)) return undefined
  // 텍스처는 뒤집혀 있으므로 다시 뒤집어 북쪽이 위, 동서 성분이 먼저 오게 함
  context.translate(0, HEIGHT * 2)
  context.scale(1, -1)
  context.drawImage(image, 0, 0, WIDTH, HEIGHT * 2)
  const { data } = context.getImageData(0, 0, WIDTH, HEIGHT * 2)
  const field = new Float32Array(WIDTH * HEIGHT * 2)
  for (let i = 0; i < field.length; i++)
    field[i] = low + ((high - low) * data[i * 4]) / 255
  return field
}

export class FlowLines {
  readonly lines: LineSegments<BufferGeometry, ShaderMaterial>
  private readonly count: number
  private readonly lat: Float32Array
  private readonly lon: Float32Array
  private readonly age: Float32Array
  /** 알갱이마다 지나온 자리(단위 구의 x, y, z)를 앞에서부터 */
  private readonly trail: Float32Array
  /** 꼬리 마디를 새로 남기기까지 지난 시간(초) */
  private since = 0
  private readonly length: Uint8Array
  private readonly position: Float32Array
  private readonly alpha: Float32Array

  constructor(count: number) {
    this.count = count
    this.lat = new Float32Array(count)
    this.lon = new Float32Array(count)
    this.age = new Float32Array(count)
    this.trail = new Float32Array(count * TAIL * 3)
    this.length = new Uint8Array(count)
    this.position = new Float32Array(count * (TAIL - 1) * 6)
    this.alpha = new Float32Array(count * (TAIL - 1) * 2)
    for (let i = 0; i < count; i++) this.born(i, Math.random())
    const geometry = new BufferGeometry()
    geometry.setAttribute(
      'position',
      new BufferAttribute(this.position, 3).setUsage(DynamicDrawUsage),
    )
    geometry.setAttribute(
      'aAlpha',
      new BufferAttribute(this.alpha, 1).setUsage(DynamicDrawUsage),
    )
    this.lines = new LineSegments(
      geometry,
      new ShaderMaterial({
        vertexShader: FLOW_VERTEX,
        fragmentShader: FLOW_FRAGMENT,
        uniforms: { uStrength: { value: 0.8 } },
        transparent: true,
        depthWrite: false,
      }),
    )
    this.lines.frustumCulled = false
  }

  /** 새 알갱이: 넓이에 고르게 놓이도록 위도는 사인값을 뽑음. 보는 곳 둘레에만 뿌려 촘촘하게 */
  private born(i: number, age = 0, focus?: Focus) {
    this.age[i] = age
    this.length[i] = 0
    if (focus && focus.reach < 1.4) {
      const turn = Math.random() * Math.PI * 2
      const away = Math.sqrt(Math.random()) * focus.reach
      const lat = focus.lat + Math.sin(turn) * away
      this.lat[i] = Math.max(-1.5, Math.min(1.5, lat))
      this.lon[i] =
        focus.lon + (Math.cos(turn) * away) / Math.max(0.15, Math.cos(lat))
      return
    }
    this.lat[i] = Math.asin(Math.random() * 2 - 1)
    this.lon[i] = Math.random() * Math.PI * 2 - Math.PI
  }

  /**
   * 한 걸음. field는 두 시각의 격자, share는 섞는 비율.
   * pace는 1m/s가 1초 동안 나아갈 각(라디안). 가까이 볼수록 작게 줘 화면의 빠르기를 비슷하게 맞춤
   */
  step(
    seconds: number,
    from: Float32Array,
    to: Float32Array,
    share: number,
    pace: number,
    focus: Focus,
  ) {
    // 땅에서 조금 띄워 흐르는 공기처럼 보이게
    const radius = 1.016
    this.since += seconds
    const mark = this.since > NODE
    if (mark) this.since = 0
    for (let i = 0; i < this.count; i++) {
      this.age[i] += seconds / 5
      if (this.age[i] > 1 + (i % 7) * 0.12) this.born(i, 0, focus)
      const x = ((((this.lon[i] / Math.PI) * 180 + 180) * 2) % WIDTH) + WIDTH
      const y = (90 - (this.lat[i] / Math.PI) * 180) * 2
      const at =
        Math.min(HEIGHT - 1, Math.max(0, Math.round(y))) * WIDTH +
        (Math.round(x) % WIDTH)
      const u = from[at] + (to[at] - from[at]) * share
      const north = at + WIDTH * HEIGHT
      const v = from[north] + (to[north] - from[north]) * share
      const stretch = Math.max(0.12, Math.cos(this.lat[i]))
      this.lat[i] = Math.max(
        -1.54,
        Math.min(1.54, this.lat[i] + v * pace * seconds),
      )
      this.lon[i] += (u * pace * seconds) / stretch

      const base = i * TAIL * 3
      // 머리는 매 프레임 나아가고, 꼬리 마디는 일정한 간격으로만 남김
      if (mark || this.length[i] === 0) {
        this.trail.copyWithin(base + 3, base, base + (TAIL - 1) * 3)
        if (this.length[i] < TAIL) this.length[i]++
      }
      const flat = Math.cos(this.lat[i]) * radius
      this.trail[base] = Math.cos(this.lon[i]) * flat
      this.trail[base + 1] = Math.sin(this.lat[i]) * radius
      this.trail[base + 2] = -Math.sin(this.lon[i]) * flat

      const live = Math.min(1, this.age[i] * 6, (1.9 - this.age[i]) * 4)
      const segment = i * (TAIL - 1)
      for (let k = 0; k < TAIL - 1; k++) {
        const out = (segment + k) * 6
        const head = base + k * 3
        // 아직 꼬리가 다 자라지 않았으면 남은 마디는 한 점으로 접음
        const tail = k + 1 < this.length[i] ? head + 3 : head
        this.position[out] = this.trail[head]
        this.position[out + 1] = this.trail[head + 1]
        this.position[out + 2] = this.trail[head + 2]
        this.position[out + 3] = this.trail[tail]
        this.position[out + 4] = this.trail[tail + 1]
        this.position[out + 5] = this.trail[tail + 2]
        const fade = k < this.length[i] ? live : 0
        this.alpha[(segment + k) * 2] = fade * (1 - k / TAIL)
        this.alpha[(segment + k) * 2 + 1] = fade * (1 - (k + 1) / TAIL)
      }
    }
    this.lines.geometry.getAttribute('position').needsUpdate = true
    this.lines.geometry.getAttribute('aAlpha').needsUpdate = true
  }

  /** 층이나 시각이 크게 바뀌면 꼬리를 모두 지움 */
  reset(focus: Focus) {
    for (let i = 0; i < this.count; i++) this.born(i, Math.random(), focus)
  }

  dispose() {
    this.lines.geometry.dispose()
    this.lines.material.dispose()
  }
}

/** 보는 곳(라디안)과 화면에 드는 반지름 */
export interface Focus {
  lat: number
  lon: number
  reach: number
}
