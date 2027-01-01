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
  }).array(),
  credit: 'string',
})
export type Meta = typeof metaSchema.infer
export type FrameInfo = typeof frameSchema.infer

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
  /** [항목 이름] → 시각(ms)과 값 */
  series: Record<string, { time: number[]; value: number[] } | undefined>
}

/** 지점이 든 파일의 줄·칸과, 그 안의 자리 */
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

const SIDE = 10
const GONE = -32768

/** 압축을 푼 지점 파일에서 한 자리의 값을 꺼냄. 시각마다 앞 값과의 차이로 적혀 있음 */
export function readPoint(
  buffer: ArrayBuffer,
  meta: Meta,
  place: LatLon,
): PointForecast {
  const cell = pointCell(place)
  const data = new Int16Array(buffer)
  const start = startOf(meta)
  const series: PointForecast['series'] = {}
  let offset = 0
  for (const group of meta.points) {
    const count = group.steps.length
    for (const [name, scale] of group.names) {
      const from = offset + (cell.y * SIDE + cell.x) * count
      const value: number[] = []
      let sum = 0
      for (let i = 0; i < count; i++) {
        // int16을 넘는 차이는 넘친 만큼 되돌아오므로 16비트로 다시 자름
        sum = ((sum + data[from + i]) << 16) >> 16
        value.push(sum === GONE ? NaN : sum / scale)
      }
      series[name] = { time: group.steps.map((h) => start + h * HOUR), value }
      offset += SIDE * SIDE * count
    }
  }
  return { at: cell.at, series }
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
