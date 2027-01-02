// 예보 자료의 모양과 시각 다루기, 지점 파일 풀기.
// 파일은 scripts/weather/forecast.py가 만듭니다.

import { type } from 'arktype'
import type { LatLon } from '@/shared/lib'

const frameSchema = type({
  low: 'number',
  high: 'number',
  curve: 'number',
  steps: 'number[]',
  'vector?': 'boolean',
  'fine?': 'boolean',
})
const metaSchema = type({
  run: 'string.date.iso',
  steps: 'number[] >= 2',
  layers: { '[string]': frameSchema },
  points: type({
    names: type(['string', 'number']).array(),
    steps: 'number[]',
    /** 5도 칸 한 변의 점 수. 20이면 0.25도 간격, 없으면 10(0.5도) */
    'side?': '10 | 20',
  }).array(),
  credit: 'string',
  /** 바닷물 온도를 분석한 날짜와 위성 구름을 찍은 시각들(새것부터). 받지 못했으면 없음 */
  'sea?': 'string',
  'clouds?': 'string[]',
})
export type Meta = typeof metaSchema.infer
export type FrameInfo = typeof frameSchema.infer

/** 지도에서 고를 수 있는 예보 모델. ECMWF가 처음 값이고, 나머지는 고른 때에만 받음 */
export const MODELS = ['ecmwf', 'gfs', 'icon'] as const
export type Model = (typeof MODELS)[number]
export const MODEL_NAMES: Record<Model, string> = {
  ecmwf: 'ECMWF IFS',
  gfs: 'NOAA GFS',
  icon: 'DWD ICON',
}
const modelSchema = type({
  run: 'string.date.iso',
  layers: { '[string]': frameSchema },
})
/** 고른 모델의 층 목록. 시각은 ECMWF와 같은 때에 시작한 계산이라 그대로 맞음 */
export interface ModelFrames {
  id: Model
  base: string
  layers: Record<string, FrameInfo>
}
export function parseModelFrames(value: unknown, run: string) {
  const found = modelSchema(value)
  // 계산을 시작한 때가 다르면(한쪽만 새로 받음) 시각이 어긋나므로 쓰지 않음
  return found instanceof type.errors ||
    Date.parse(found.run) !== Date.parse(run)
    ? null
    : found.layers
}

/** 그 층을 그 시각에 어느 모델의 그림으로 보일지: 고른 모델에 없거나(ICON의 안개 등) 끝난 뒤면 ECMWF 쪽 */
export function framesFor(
  meta: Meta,
  chosen: ModelFrames | undefined,
  layer: string,
  hours: number,
): { model: Model; info: FrameInfo | undefined } {
  const info =
    chosen && Object.hasOwn(chosen.layers, layer)
      ? chosen.layers[layer]
      : undefined
  if (chosen && info && hours <= info.steps[info.steps.length - 1])
    return { model: chosen.id, info }
  return {
    model: 'ecmwf',
    info: Object.hasOwn(meta.layers, layer) ? meta.layers[layer] : undefined,
  }
}

/** 받은 값이 기대한 모양이 아니면 null */
export function parseMeta(value: unknown): Meta | null {
  const meta = metaSchema(value)
  return meta instanceof type.errors ? null : meta
}

const HOUR = 3_600_000
export const startOf = (meta: Meta) => Date.parse(meta.run)
export const endOf = (meta: Meta) =>
  startOf(meta) + meta.steps[meta.steps.length - 1] * HOUR

/** 그 시각의 앞뒤 자료 두 장과 섞는 비율 */
export function between(steps: readonly number[], hours: number) {
  const last = steps.length - 1
  const next = steps.findIndex((step) => step >= hours)
  if (next === 0) return { from: steps[0], to: steps[0], share: 0 }
  if (next < 0) return { from: steps[last], to: steps[last], share: 0 }
  const from = steps[next - 1]
  const to = steps[next]
  return { from, to, share: (hours - from) / (to - from) }
}
export const hoursAt = (meta: Meta, time: number) =>
  (time - startOf(meta)) / HOUR

/** 한 지점의 예보: 항목마다 시각별 값(빈 값은 NaN) */
export interface PointForecast {
  at: LatLon
  /** 바닷가라 그 자리에 파도 자료가 없으면 가장 가까운 물 위의 칸에서 읽음 */
  sea?: { at: LatLon; around: LatLon[] }
  /** [항목 이름] → 시각(ms)과 값 */
  series: Record<string, { time: number[]; value: number[] } | undefined>
}

/** 지점이 든 파일의 줄·칸과, 그 안의 자리. 정시 자료와 평년값(normals)이 같은 칸 나누기를 씀 */
export function pointCell({ lat, lon }: LatLon) {
  const y = Math.min(359, Math.max(0, Math.round((90 - lat) * 2)))
  const x = ((Math.round((lon + 180) * 2) % 720) + 720) % 720
  return {
    row: Math.floor(y / 10),
    column: Math.floor(x / 10),
    y: y % 10,
    x: x % 10,
    at: { lat: 90 - y / 2, lon: x / 2 - 180 },
  }
}

/**
 * 예보의 지점 파일이 나눈 칸. 0.25도 자료가 든 파일이면 그 간격으로 파일을 고르고,
 * 같은 파일의 0.5도 자료는 그 안에서 가장 가까운 점을 씀
 */
export function forecastCell(meta: Meta, place: LatLon) {
  if (!meta.points.some((group) => group.side === 20)) {
    const cell = pointCell(place)
    return { ...cell, fine: { y: cell.y, x: cell.x } }
  }
  const y = Math.min(719, Math.max(0, Math.round((90 - place.lat) * 4)))
  const x = ((Math.round((place.lon + 180) * 4) % 1440) + 1440) % 1440
  const fine = { y: y % 20, x: x % 20 }
  const row = Math.floor(y / 20)
  const column = Math.floor(x / 20)
  return {
    row,
    column,
    y: Math.min(9, Math.round(fine.y / 2)),
    x: Math.min(9, Math.round(fine.x / 2)),
    fine,
    at: { lat: 90 - y / 4, lon: x / 4 - 180 },
  }
}

const SIDE = 10
const GONE = -32768

/** 물 위의 칸에서 읽을 항목 */
const SEA = [
  'wave',
  'period',
  'from',
  'windsea',
  'swell',
  'swellperiod',
  'swellfrom',
  'sea',
  'seadiff',
]
/** 이만큼(칸, 0.5도) 안의 물로 바다가 어느 쪽인지 봄 */
const REACH = 2
/** 가장 가까운 물이 이보다 멀면 바닷가가 아님(40km쯤) */
const SHORE = 0.72

/** 압축을 푼 지점 파일에서 한 자리의 값을 꺼냄. 시각마다 앞 값과의 차이로 적혀 있음 */
export function readPoint(
  buffer: ArrayBuffer,
  meta: Meta,
  place: LatLon,
): PointForecast {
  const cell = forecastCell(meta, place)
  /** 0.5도 칸(y, x)의 가운데 */
  const spot = (y: number, x: number) => ({
    lat: 90 - cell.row * 5 - y / 2,
    lon: cell.column * 5 - 180 + x / 2,
  })
  const data = new Int16Array(buffer)
  const start = startOf(meta)
  // 항목마다 파일의 어디에 있는지
  const where = new Map<
    string,
    { offset: number; scale: number; steps: readonly number[]; side: number }
  >()
  let offset = 0
  for (const { names, steps, side = SIDE } of meta.points)
    for (const [name, scale] of names) {
      where.set(name, { offset, scale, steps, side })
      offset += side * side * steps.length
    }
  const first = (name: string, y: number, x: number) => {
    const found = where.get(name)
    return found
      ? data[found.offset + (y * SIDE + x) * found.steps.length]
      : GONE
  }
  // 둘레에서 파도 자료가 있는 칸들. 가장 가까운 것이 그 자리의 바다
  const wet: { x: number; y: number; away: number; at: LatLon }[] = []
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++) {
      if (first('wave', y, x) === GONE) continue
      const at = spot(y, x)
      const away = Math.hypot(
        (at.lat - place.lat) * 2,
        (at.lon - place.lon) * 2 * Math.cos((place.lat * Math.PI) / 180),
      )
      if (away <= REACH) wet.push({ x, y, away, at })
    }
  wet.sort((a, b) => a.away - b.away)
  const shore = (wet.at(0)?.away ?? Infinity) <= SHORE ? wet[0] : undefined
  const series: PointForecast['series'] = {}
  for (const [name, { offset: base, scale, steps, side }] of where) {
    const { x, y } =
      side > SIDE ? cell.fine : shore && SEA.includes(name) ? shore : cell
    const from = base + (y * side + x) * steps.length
    const value: number[] = []
    let sum = 0
    for (let i = 0; i < steps.length; i++) {
      // int16을 넘는 차이는 넘친 만큼 되돌아오므로 16비트로 다시 자름
      sum = ((sum + data[from + i]) << 16) >> 16
      value.push(sum === GONE ? NaN : sum / scale)
    }
    series[name] = { time: steps.map((h) => start + h * HOUR), value }
  }
  return {
    at: cell.at,
    sea: shore && { at: shore.at, around: wet.map((one) => one.at) },
    series,
  }
}

/** 시각 사이를 곧은 선으로 이은 값. 범위 밖이나 빈 값이면 NaN */
export function valueAt(
  point: PointForecast,
  name: string,
  time: number,
): number {
  const line = point.series[name]
  if (!line) return NaN
  const { time: times, value } = line
  if (time <= times[0]) return value[0]
  const next = times.findIndex((t) => t >= time)
  if (next < 0) return value[value.length - 1]
  const share = (time - times[next - 1]) / (times[next] - times[next - 1])
  return value[next - 1] + (value[next] - value[next - 1]) * share
}
