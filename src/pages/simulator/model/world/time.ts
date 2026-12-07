// 시뮬레이션 시간의 재생 속도와, 날짜의 "시각"만 바꾸는 계산입니다.

import {
  DAYS_PER_YEAR,
  dateToDecimalYear,
  decimalYearToDate,
} from '@/shared/lib'

/** 재생 속도의 이름. 실제 1초에 시뮬레이션 시간이 얼마나 흐르는지를 뜻합니다(1시간 ~ 10년) */
export type SpeedId = 'hour' | 'day' | 'month' | 'year' | 'decade'

export interface Speed {
  id: SpeedId
  label: string
  yearsPerSecond: number
}

/** 속도 목록. yearsPerSecond는 "실제 1초에 흐르는 연도 수"입니다. 예: 1일 속도는 1/365.2425년 */
export const SPEEDS: Speed[] = [
  { id: 'hour', label: '1시간', yearsPerSecond: 1 / (DAYS_PER_YEAR * 24) },
  { id: 'day', label: '1일', yearsPerSecond: 1 / DAYS_PER_YEAR },
  { id: 'month', label: '1개월', yearsPerSecond: 1 / 12 },
  { id: 'year', label: '1년', yearsPerSecond: 1 },
  { id: 'decade', label: '10년', yearsPerSecond: 10 },
]

/**
 * id로 속도를 바로 찾는 표. Object.fromEntries는 [키, 값] 쌍의 배열을 객체로 바꿉니다.
 * 끝의 `as Record<…>`는 fromEntries가 키 타입을 string으로 넓혀 버려서 원래 타입을 다시 알려 주는 것입니다
 */
export const SPEED_BY_ID = Object.fromEntries(
  SPEEDS.map((s) => [s.id, s]),
) as Record<SpeedId, Speed>

/**
 * 시뮬레이션이 시작하는 시각: 2026-11-12 03:00 UTC(한국 시각 정오). 처음 화면에서 한국이 낮이 되게 골랐습니다.
 * Date.UTC의 달은 0부터 세어 10이 11월입니다
 */
export const START_YEAR = dateToDecimalYear(
  new Date(Date.UTC(2026, 10, 12, 3, 0)),
)

/**
 * 하루보다 빠른 속도(1개월·1년·10년)에서는 하루가 1초도 안 되어 지나가 낮과 밤이 깜빡거립니다.
 * 그래서 이런 속도에서는 "시각"을 고정하고 날짜만 흐르게 합니다. 이 함수는 그 속도인지 알려 줍니다
 */
export function isHourFrozen(speed: SpeedId): boolean {
  return SPEED_BY_ID[speed].yearsPerSecond > 1 / DAYS_PER_YEAR
}

/** 날짜는 그대로 두고 UTC 시각(시)만 바꾼 소수 연도를 돌려줍니다 */
export function withUtcHour(year: number, hour: number): number {
  const date = decimalYearToDate(year)
  // 그날의 자정(UTC 0시) 시각을 밀리초로
  const midnight = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  )
  // 자정 + 시간(1시간 = 3,600,000밀리초)
  return dateToDecimalYear(new Date(midnight + hour * 3_600_000))
}

/** withUtcHour의 반대: 그 소수 연도가 UTC로 몇 시(소수 포함)인지 */
export function utcHourOf(year: number): number {
  const date = decimalYearToDate(year)
  const midnight = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  )
  return (date.getTime() - midnight) / 3_600_000
}
