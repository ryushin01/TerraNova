// '지금' 자료의 모양. 파일은 scripts/weather/live.ts가 만들며, 없을 수도 있습니다.

import { type } from 'arktype'
import { distanceKm } from '@/shared/lib'
import type { LatLon } from '@/shared/lib'
import type { OrbitRow } from './sky'

const maybe = 'number | null'

/** 배열의 배열을 줄마다 검사해, 깨진 줄만 버림 */
function rows<T>(check: (value: unknown) => T | undefined) {
  return (value: unknown): T[] =>
    Array.isArray(value)
      ? value.flatMap((row) => {
          const good = check(row)
          return good === undefined ? [] : [good]
        })
      : []
}
const good = <T>(value: T | InstanceType<typeof type.errors>) =>
  value instanceof type.errors ? undefined : value

const stationRow = type([
  'string',
  'number',
  'number',
  'number',
  'number',
  maybe,
  maybe,
  maybe,
  maybe,
])
export interface Station extends LatLon {
  id: string
  time: number
  t: number
  from: number | null
  wind: number | null
  pressure: number | null
  visibility: number | null
}
export const parseStations = rows((value): Station | undefined => {
  const row = good(stationRow(value))
  if (!row) return undefined
  const [id, lat, lon, seconds, t, from, wind, pressure, visibility] = row
  return {
    id,
    lat,
    lon,
    time: seconds * 1000,
    t,
    from,
    wind,
    pressure,
    visibility,
  }
})
/** 60km 안의 가장 가까운 관측소 */
export function nearestStation(list: readonly Station[], place: LatLon) {
  let best: { station: Station; away: number } | undefined
  for (const station of list) {
    if (Math.abs(station.lat - place.lat) > 0.6) continue
    const away = distanceKm(place, station)
    if (away < (best?.away ?? 60)) best = { station, away }
  }
  return best
}

const quakeRow = type([
  'number',
  'number',
  'number',
  'number',
  'number',
  'string | null',
])
export const parseQuakes = rows((value) => good(quakeRow(value)))
const fireRow = type(['number', 'number', 'number'])
export const parseFires = rows((value) => good(fireRow(value)))
const cycloneRow = type([
  'number',
  'number',
  'string | null',
  'string | null',
  maybe,
  'number',
  // 지나온 길과 예보된 길
  type(['number', 'number']).array(),
])
export const parseCyclones = rows((value) => good(cycloneRow(value)))
const volcanoRow = type(['number', 'number', 'string', 'string', 'number'])
export const parseVolcanoes = rows((value) => good(volcanoRow(value)))
const orbitRow = type([
  'string',
  'string',
  'number',
  'number',
  'number',
  'number',
  'number',
  'number',
  'number',
])
export const parseOrbits = rows((value): OrbitRow | undefined =>
  good(orbitRow(value)),
)

const modelsSchema = type({
  times: 'string[]',
  cities: {
    '[string]': type([
      type('number | null').array(),
      type('number | null').array(),
    ]).array(),
  },
})
/** 세 모델의 예보. 차례는 ECMWF, GFS, ICON */
export const MODEL_NAMES = ['ECMWF', 'GFS', 'ICON'] as const
export interface Comparison {
  times: number[]
  /** 모델마다 [기온, 3시간 강수] */
  series: { t: (number | null)[]; rain: (number | null)[] }[]
  /** 비교한 도시까지의 거리(km) */
  away: number
}
export function parseModels(value: unknown) {
  const data = modelsSchema(value)
  if (data instanceof type.errors) return undefined
  return data
}
export type Models = NonNullable<ReturnType<typeof parseModels>>

/** 그 자리에서 120km 안에 든 비교 도시의 자료 */
export function comparisonAt(
  models: Models,
  place: LatLon,
): Comparison | undefined {
  let best: { key: string; away: number } | undefined
  for (const key of Object.keys(models.cities)) {
    const [lat, lon] = key.split(',').map(Number)
    if (Math.abs(lat - place.lat) > 1.2) continue
    const away = distanceKm(place, { lat, lon })
    if (away < (best?.away ?? 120)) best = { key, away }
  }
  if (!best) return undefined
  return {
    times: models.times.map((time) => Date.parse(`${time}:00Z`)),
    series: models.cities[best.key].map(([t, rain]) => ({ t, rain })),
    away: best.away,
  }
}
