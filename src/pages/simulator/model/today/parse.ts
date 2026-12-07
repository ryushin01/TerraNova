// 오늘의 지구 자료를 검사하고 정리하는 파일입니다(ArkType).
// 두 곳에서 씁니다:
// 1) 배포할 때 scripts/fetch-today.ts(Node)가 USGS·NOAA의 원본을 우리 모양으로 바꿀 때
// 2) 브라우저가 사이트 안의 today.json을 읽을 때(모양이 다르면 내장 스냅숏으로 넘어감)
// 주의: Node 스크립트가 그대로 가져다 쓰므로, 이 파일은 앱의 다른 모듈을 "값으로" 가져오면 안 됩니다
// (경로 별칭 @/…를 Node가 모름). 타입 가져오기(import type)와 패키지는 괜찮습니다.

import { type } from 'arktype'
import type { KpReading, TodayData, TodayQuake } from './today'

/** 소수점 아래 digits자리로 반올림 */
const round = (value: number, digits: number) => {
  const f = 10 ** digits
  return Math.round(value * f) / f
}

// USGS 지진 한 건에서 우리가 쓰는 부분의 모양.
// - 'id?'처럼 키 끝에 ?를 붙이면 "없어도 됨", 'unknown'은 "무엇이든"(쓰기 전에 직접 확인)
// - 좌표는 [경도, 위도, 깊이?, …나머지]. 순서가 위도·경도가 아니라 경도·위도임에 주의(GeoJSON 규칙)
// - ArkType의 'number'는 NaN을 받지 않습니다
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

// 전체는 "features 배열이 있다"만 확인하고, 항목은 하나씩 따로 검사합니다(한 건이 이상해도 나머지는 살리려고)
const usgsCollection = type({ features: 'unknown[]' })

/** USGS의 GeoJSON → 우리 모양의 지진 목록(최근 순). 모양이 다른 항목은 건너뜁니다 */
export function parseUsgs(json: unknown): TodayQuake[] {
  const collection = usgsCollection(json)
  if (collection instanceof type.errors) return []
  const quakes: TodayQuake[] = []
  for (const item of collection.features) {
    const feature = usgsFeature(item)
    if (feature instanceof type.errors) continue
    const p = feature.properties
    // 배열 구조 분해에 기본값: 깊이가 없으면 0
    const [lon, lat, depth = 0] = feature.geometry.coordinates
    // 숫자지만 무한대인 값도 걸러 냄. every는 "모두 조건에 맞으면 true"
    if (![lon, lat, depth].every(Number.isFinite)) continue
    quakes.push({
      // id가 없으면 code, 그것도 없으면 순번을 id로
      id: String(feature.id ?? p.code ?? quakes.length),
      time: p.time,
      mag: p.mag,
      depthKm: Math.round(depth),
      lat: round(lat, 2),
      lon: round(lon, 2),
      place: typeof p.place === 'string' ? p.place : '',
      // USGS는 쓰나미 정보가 나간 지진에 tsunami: 1을 답니다
      tsunami: p.tsunami === 1,
    })
  }
  return quakes.sort((a, b) => b.time - a.time)
}

/**
 * NOAA의 시각 글자("2026-11-13T00:00:00" 또는 "2024-05-10 21:00:00.000")를 표준 UTC 글자("…Z")로 통일합니다.
 * 끝에 Z가 없으면 Date.parse가 보는 사람의 시간대로 읽어 버리기 때문입니다
 */
function utcTime(tag: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})/.exec(tag)
  return m ? `${m[1]}T${m[2]}Z` : null
}

// 객체 형식의 Kp 한 줄. 필드 이름이 Kp일 때도 kp일 때도 있어 둘 다 받습니다
const kpRecord = type({
  'time_tag?': 'unknown',
  'Kp?': 'unknown',
  'kp?': 'unknown',
})

/**
 * NOAA의 Kp 자료 → 오래된 순 Kp 목록.
 * NOAA가 형식을 바꾼 적이 있어 두 가지를 모두 받습니다: 객체 배열, 그리고 첫 줄이 머리줄인 배열의 배열
 */
export function parseKp(json: unknown): KpReading[] {
  if (!Array.isArray(json)) return []
  const readings: KpReading[] = []
  for (const row of json) {
    let tag: unknown
    let value: unknown
    // 배열 형식이면 [시각, 값, …]에서 앞의 둘을 꺼냄. 머리줄("time_tag", "Kp")은 아래의 시각·숫자 확인에서 저절로 걸러집니다
    if (Array.isArray(row)) [tag, value] = row
    else {
      const record = kpRecord(row)
      if (!(record instanceof type.errors)) {
        tag = record.time_tag
        value = record.Kp ?? record.kp
      }
    }
    const time = typeof tag === 'string' ? utcTime(tag) : null
    // 값은 숫자로도 글자("4.67")로도 옵니다. 빈 글자는 Number('')가 0이 되어 버리므로 따로 걸러 NaN으로 둡니다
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
 * 사이트 안의 today.json이 이 앱이 아는 모양인지 검사하는 규칙.
 * 지진은 번호·시각·규모·위경도가 꼭 있어야 하고, 깊이·위치 설명·쓰나미 표시는 빠졌으면 기본값(0·빈 글자·false)으로 채웁니다.
 * 'number = 0'이 "없으면 0"이라는 ArkType 문법입니다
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

/** 받은 자료를 검사합니다. 모양이 다르면 null(부르는 쪽이 내장 스냅숏으로 넘어감) */
export function parseTodayData(value: unknown): TodayData | null {
  const data = todayDataSchema(value)
  return data instanceof type.errors ? null : data
}
