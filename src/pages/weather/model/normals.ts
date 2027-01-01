// 평년값(1991~2020년)과 지난 45일: 오늘이 이맘때치고 더운지 추운지.
// 평년 파일은 scripts/weather/normals.py, 지난 날들은 scripts/weather/live.ts가 만듭니다.

import { type } from 'arktype'
import { distanceKm } from '@/shared/lib'
import type { LatLon } from '@/shared/lib'
import { pointCell } from './data'

const DAY = 86_400_000
const SIDE = 10
/** 파일에 든 값의 차례 */
const KINDS = [
  'high',
  'highLow',
  'highHigh',
  'highRare',
  'low',
  'lowLow',
  'lowHigh',
  'lowRare',
] as const
/** high·low 평균, 그 10%~90% 범위, 백에 하루쯤 넘는 값(Rare) */
export type Normal = Record<(typeof KINDS)[number], number>

/** 달마다 한 벌. 바다라 자료가 없으면 undefined */
export function readNormals(
  buffer: ArrayBuffer,
  place: LatLon,
): Normal[] | undefined {
  const { x, y } = pointCell(place)
  const data = new Uint8Array(buffer)
  const months = Array.from({ length: 12 }, (_, month): Normal => {
    const at = (kind: (typeof KINDS)[number]) =>
      data[((KINDS.indexOf(kind) * 12 + month) * SIDE + y) * SIDE + x] / 2 -
      70.5
    return {
      high: at('high'),
      highLow: at('highLow'),
      highHigh: at('highHigh'),
      highRare: at('highRare'),
      low: at('low'),
      lowLow: at('lowLow'),
      lowHigh: at('lowHigh'),
      lowRare: at('lowRare'),
    }
  })
  return months[0].high < -70 ? undefined : months
}

/** 달 가운데의 값 사이를 이어 그날의 평년값을 구함 */
export function normalOn(months: readonly Normal[], time: number): Normal {
  const date = new Date(time)
  const start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)
  const size =
    (Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) - start) / DAY
  const at = date.getUTCMonth() + (time - start) / DAY / size - 0.5
  const from = Math.floor(at)
  const share = at - from
  const a = months[(from + 12) % 12]
  const b = months[(from + 13) % 12]
  const mix = (kind: keyof Normal) => a[kind] + (b[kind] - a[kind]) * share
  return {
    high: mix('high'),
    highLow: mix('highLow'),
    highHigh: mix('highHigh'),
    highRare: mix('highRare'),
    low: mix('low'),
    lowLow: mix('lowLow'),
    lowHigh: mix('lowHigh'),
    lowRare: mix('lowRare'),
  }
}

/** 오늘 최고 기온이 이맘때의 어디쯤인지 */
export const rank = (high: number, normal: Normal) =>
  high >= normal.highRare
    ? 'rareHot'
    : high > normal.highHigh
      ? 'hot'
      : high < normal.highLow
        ? 'cold'
        : 'usual'

const line = type('number | null').array()
const recentSchema = type({
  first: 'string',
  cities: { '[string]': type([line, line]) },
})
export interface PastDay {
  time: number
  high: number
  low: number
}
export function parseRecent(value: unknown) {
  const data = recentSchema(value)
  return data instanceof type.errors ? null : data
}

/** 40km 안에서 가장 가까운 도시의 지난 날들(정오 기준 시각) */
export function recentAt(
  recent: NonNullable<ReturnType<typeof parseRecent>>,
  place: LatLon,
): PastDay[] {
  let best: { key: string; away: number } | undefined
  for (const key of Object.keys(recent.cities)) {
    const [lat, lon] = key.split(',').map(Number)
    if (Math.abs(lat - place.lat) > 0.5) continue
    const away = distanceKm(place, { lat, lon })
    if (away < (best?.away ?? 40)) best = { key, away }
  }
  if (!best) return []
  const [highs, lows] = recent.cities[best.key]
  const first = Date.parse(`${recent.first}T12:00:00Z`)
  return highs.flatMap((high, i) => {
    const low = lows[i]
    return high === null || low === null
      ? []
      : [{ time: first + i * DAY, high, low }]
  })
}
