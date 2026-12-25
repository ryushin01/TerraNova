// '오늘의 지구': 실제 세계의 최근 지진(USGS)과 지자기 활동(NOAA Kp)을 지구 위에 보여 주는 기능의 모델입니다.
//
// 자료는 배포할 때(매일 한 번) 받아 사이트 안의 파일(data/today.json)로 넣습니다.
// 방문자의 브라우저는 외부 API를 부르지 않으므로, API가 멈추거나 오프라인이어도 마지막 자료가 보입니다.
// 받은 자료의 검사 코드(ArkType)는 첫 화면 묶음을 가볍게 하려고 parse.ts에 따로 두었습니다.

/** 실제 지진 한 건 */
export interface TodayQuake {
  id: string
  /** 발생 시각 (UTC ms) */
  time: number
  mag: number
  depthKm: number
  lat: number
  lon: number
  /** USGS가 붙인 위치 설명 (영어) */
  place: string
  /** 쓰나미 정보가 나간 지진 */
  tsunami: boolean
}

/** 지자기 Kp 한 구간. Kp는 지구 자기장이 얼마나 흔들리는지를 0~9로 나타낸 지수(높을수록 오로라가 낮은 위도까지 내려옴) */
export interface KpReading {
  /** 3시간 구간의 시작 (UTC, ISO) */
  time: string
  kp: number
}

/** 오늘의 지구 자료 전체 */
export interface TodayData {
  /** 자료를 받은 시각 (UTC, ISO) */
  fetchedAt: string
  /** 지난 7일 규모 4.5 이상 지진, 최근 순 */
  quakes: TodayQuake[]
  /** 3시간 간격 지자기 Kp, 오래된 순 */
  kp: KpReading[]
}

/** 지자기 활동 등급: 조용 · 활발 · G1~G5(NOAA 지자기 폭풍 등급) */
export type KpLevel = 'quiet' | 'active' | 'g1' | 'g2' | 'g3' | 'g4' | 'g5'

/**
 * Kp → NOAA 등급. Kp는 1/3 단위(5−는 4.67, 5+는 5.33)로 나오고 5−부터 G1으로 봅니다.
 * 0.34를 더해 내림하면 4.67 → 5, 4.33 → 4가 되어 이 경계를 맞출 수 있습니다
 */
export function kpLevel(kp: number): KpLevel {
  const band = Math.floor(kp + 0.34)
  if (band >= 9) return 'g5'
  if (band >= 8) return 'g4'
  if (band >= 7) return 'g3'
  if (band >= 6) return 'g2'
  if (band >= 5) return 'g1'
  if (band >= 4) return 'active'
  return 'quiet'
}

/**
 * Kp별 오로라: 띠가 내려오는 지자기 위도(도)와 밝기.
 * G3~G5(Kp 7~9)는 가상 태양 폭풍 기능(SOLAR_SPEC)과 같은 값을 써서 둘이 어긋나지 않게 했고,
 * 조용할 때(Kp 0~3)도 지자기 위도 63~67도에 옅은 띠가 있습니다.
 * ReadonlyArray는 읽기만 하는 배열 타입입니다
 */
const AURORA_BY_KP: ReadonlyArray<{
  kp: number
  lat: number
  strength: number
}> = [
  { kp: 0, lat: 67, strength: 0.25 },
  { kp: 3, lat: 63, strength: 0.3 },
  { kp: 5, lat: 57, strength: 0.45 },
  { kp: 6, lat: 54, strength: 0.52 },
  { kp: 7, lat: 50, strength: 0.6 },
  { kp: 8, lat: 45, strength: 0.75 },
  { kp: 9, lat: 40, strength: 0.9 },
]

/** Kp → 오로라의 위도와 밝기. 표의 두 점 사이 값은 직선으로 이어(선형 보간) 구합니다 */
export function kpAurora(kp: number): { lat: number; strength: number } {
  const k = Math.min(9, Math.max(0, kp))
  for (let i = 0; i < AURORA_BY_KP.length; i++) {
    const at = AURORA_BY_KP[i]
    // 표에서 k보다 크거나 같은 첫 점을 찾음
    if (k > at.kp) continue
    // 표의 점과 딱 맞으면 그 값
    if (i === 0 || k === at.kp) return { lat: at.lat, strength: at.strength }
    const from = AURORA_BY_KP[i - 1]
    // 앞 점과 이 점 사이에서 k가 차지하는 비율(0~1)로 섞음
    const t = (k - from.kp) / (at.kp - from.kp)
    return {
      lat: from.lat + (at.lat - from.lat) * t,
      strength: from.strength + (at.strength - from.strength) * t,
    }
  }
  return { lat: 40, strength: 0.9 }
}

/** 오늘의 지구 요약(패널 위쪽 숫자들) */
export interface TodaySummary {
  fetchedAt: string
  quakeCount: number
  largest: TodayQuake | undefined
  kpNow: KpReading | undefined
  /** 마지막 Kp 앞 24시간의 최대 */
  kpMax24h: number
  /** 자료를 받은 지 너무 오래됐는지(지금 시각을 넘겨 준 때만 판정) */
  stale: boolean
}

/** 자료는 하루 한 번 받으므로, 그 두 배(48시간) 넘게 새 자료가 없으면 갱신이 멈춘 것으로 봄. 하루 건너뛰거나 예약 실행이 늦는 것은 넘어감 */
const STALE_AFTER_MS = 48 * 3_600_000

/** 자료를 요약합니다: 지진 수, 가장 큰 지진, 지금 Kp, 지난 24시간의 최대 Kp, 자료가 오래됐는지 */
export function summarizeToday(data: TodayData, now?: number): TodaySummary {
  // reduce<TodayQuake | undefined>: 누적값의 타입을 직접 알려 줌(시작값이 undefined라 추론만으로는 부족)
  const largest = data.quakes.reduce<TodayQuake | undefined>(
    (best, q) => (!best || q.mag > best.mag ? q : best),
    undefined,
  )
  const kpNow = data.kp.at(-1)
  // 마지막 Kp 시각에서 24시간 앞. Kp가 하나도 없으면 +Infinity라서 아래 filter에 아무것도 통과하지 못함(최대 0)
  const since = kpNow
    ? Date.parse(kpNow.time) - 24 * 3_600_000
    : Number.POSITIVE_INFINITY
  const kpMax24h = data.kp
    .filter((r) => Date.parse(r.time) > since)
    .reduce((max, r) => Math.max(max, r.kp), 0)
  return {
    fetchedAt: data.fetchedAt,
    quakeCount: data.quakes.length,
    largest,
    kpNow,
    kpMax24h,
    stale:
      now !== undefined && now - Date.parse(data.fetchedAt) > STALE_AFTER_MS,
  }
}
