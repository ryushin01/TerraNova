/**
 * 오늘의 지구 자료의 검사·정리 (ArkType). 첫 화면 묶음에 넣지 않도록 앱에서는 필요할 때 따로 받습니다.
 * scripts/fetch-today.ts가 Node에서 그대로 쓰므로 앱의 다른 모듈(경로 별칭 포함)은 값으로 가져오지 않음(타입과 패키지는 됨)
 */
import { type } from 'arktype'
import type { KpReading, TodayData, TodayQuake } from './today'

const round = (value: number, digits: number) => {
  const f = 10 ** digits
  return Math.round(value * f) / f
}

/**
 * USGS 지진 한 건에서 쓰는 값. 좌표는 [경도, 위도, 깊이?, …], 깊이가 없으면 0
 * (`number`는 NaN을 받지 않음)
 */
const usgsFeature = type({
  'id?': 'unknown',
  properties: {
    mag: 'number',
    time: 'number',
    'place?': 'unknown',
    'code?': 'unknown',
    'tsunami?': 'unknown',
  },
  geometry: {
    coordinates: ['number', 'number', 'number?', '...', 'unknown[]'],
  },
})

const usgsCollection = type({ features: 'unknown[]' })

/** USGS GeoJSON(earthquake.usgs.gov/earthquakes/feed) → 최근 순 지진 */
export function parseUsgs(json: unknown): TodayQuake[] {
  const collection = usgsCollection(json)
  if (collection instanceof type.errors) return []
  const quakes: TodayQuake[] = []
  for (const item of collection.features) {
    const feature = usgsFeature(item)
    if (feature instanceof type.errors) continue
    const p = feature.properties
    const [lon, lat, depth = 0] = feature.geometry.coordinates
    if (![lon, lat, depth].every(Number.isFinite)) continue
    quakes.push({
      id: String(feature.id ?? p.code ?? quakes.length),
      time: p.time,
      mag: p.mag,
      depthKm: Math.round(depth),
      lat: round(lat, 2),
      lon: round(lon, 2),
      place: typeof p.place === 'string' ? p.place : '',
      tsunami: p.tsunami === 1,
    })
  }
  return quakes.sort((a, b) => b.time - a.time)
}

/** "2026-11-13T00:00:00"·"2024-05-10 21:00:00.000" → "2026-11-13T00:00:00Z" */
function utcTime(tag: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})/.exec(tag)
  return m ? `${m[1]}T${m[2]}Z` : null
}

/** 객체 형식의 Kp 한 줄 (값은 아래에서 글자·숫자 모두 받음) */
const kpRecord = type({
  'time_tag?': 'unknown',
  'Kp?': 'unknown',
  'kp?': 'unknown',
})

/** NOAA SWPC noaa-planetary-k-index.json → 오래된 순 Kp (객체 배열, 머리줄이 있는 옛 배열 형식 모두) */
export function parseKp(json: unknown): KpReading[] {
  if (!Array.isArray(json)) return []
  const readings: KpReading[] = []
  for (const row of json) {
    let tag: unknown
    let value: unknown
    if (Array.isArray(row)) [tag, value] = row
    else {
      const record = kpRecord(row)
      if (!(record instanceof type.errors)) {
        tag = record.time_tag
        value = record.Kp ?? record.kp
      }
    }
    const time = typeof tag === 'string' ? utcTime(tag) : null
    const kp =
      typeof value === 'number'
        ? value
        : typeof value === 'string' && value.trim() !== ''
          ? Number(value)
          : Number.NaN
    if (time && Number.isFinite(kp)) readings.push({ time, kp })
  }
  return readings.sort((a, b) => a.time.localeCompare(b.time))
}

/**
 * 받은 today.json이 이 앱이 아는 모양인지. 지진은 번호·시각·규모·위경도가 있어야 하고,
 * 깊이·위치 설명·쓰나미 표시가 빠졌으면 0·빈 글자·false로 채움
 */
export const todayDataSchema = type({
  fetchedAt: 'string',
  quakes: type({
    id: 'string',
    time: 'number',
    mag: 'number',
    lat: 'number',
    lon: 'number',
    depthKm: 'number = 0',
    place: "string = ''",
    tsunami: 'boolean = false',
  }).array(),
  kp: type({ time: 'string', kp: 'number' }).array(),
})

/** 받은 자료를 검사합니다. 모양이 다르면 null */
export function parseTodayData(value: unknown): TodayData | null {
  const data = todayDataSchema(value)
  return data instanceof type.errors ? null : data
}
