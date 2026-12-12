// 날짜와 태양 위치를 계산하는 순수 함수 모음입니다(astro = 천문).
// 시뮬레이터는 시간을 "소수 연도"(2026.5 = 2026년의 한가운데)로 다루므로, 이를 실제 날짜로 바꾸는 함수가 필요합니다.
// 순수 함수: 같은 입력에 늘 같은 결과를 내고 바깥 상태를 바꾸지 않는 함수라, 테스트하기 쉽습니다.

import type { LatLon } from './geo'

/** 그레고리력의 평균 1년 일수(윤년을 고려한 값) */
export const DAYS_PER_YEAR = 365.2425

/** 소수 연도를 그 해의 날짜·시각으로 바꿉니다. 예: 2026.5 → 2026년 7월 2일 무렵 */
export function decimalYearToDate(year: number): Date {
  // 정수 부분(연도)만 떼어 냄
  const y = Math.floor(year)
  // 그 해 1월 1일과 다음 해 1월 1일의 시각(밀리초). Date.UTC의 달은 0부터 셉니다(0 = 1월).
  // UTC를 쓰는 까닭: 보는 사람의 시간대와 상관없이 같은 결과가 나오게 하려는 것
  const start = Date.UTC(y, 0, 1)
  const end = Date.UTC(y + 1, 0, 1)
  // 소수 부분(0~1)만큼 그 해의 길이를 나아간 시각. 윤년이면 end - start가 하루 더 길어 저절로 맞습니다
  return new Date(start + (year - y) * (end - start))
}

/** decimalYearToDate의 반대: 날짜를 소수 연도로 바꿉니다 */
export function dateToDecimalYear(date: Date): number {
  const y = date.getUTCFullYear()
  const start = Date.UTC(y, 0, 1)
  const end = Date.UTC(y + 1, 0, 1)
  return y + (date.getTime() - start) / (end - start)
}

/** 1월 1일을 0으로 하는 그 해의 날 수(소수 포함). 86_400_000은 하루의 밀리초(숫자 사이 _는 읽기 쉽게 넣는 구분 기호) */
function dayOfYear(year: number): number {
  const date = decimalYearToDate(year)
  return (date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86_400_000
}

/**
 * 태양이 머리 바로 위에 있는 지점(태양 직하점)을 구합니다. 지구의 낮과 밤 경계를 그릴 때 씁니다.
 * - 위도 = 태양 적위: 지축이 23.44도 기울어 있어 1년 동안 남북으로 오르내립니다(코사인 근사).
 * - 경도 = UTC 시각: 지구는 1시간에 15도 돌므로, UTC 12시에 경도 0도가 정오입니다.
 */
export function subsolarPoint(year: number): LatLon {
  const date = decimalYearToDate(year)
  const doy = dayOfYear(year)
  // 동지(12월 21일쯤)가 1월 1일보다 약 10일 앞이라 +10. 그날 적위가 가장 낮습니다(−23.44도)
  const declination =
    -23.44 * Math.cos(((2 * Math.PI) / DAYS_PER_YEAR) * (doy + 10))
  // 시·분·초를 소수 시간으로
  const utcHours =
    date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600
  // 정오(12시)에서 벗어난 시간 × 15도
  let lon = (12 - utcHours) * 15
  // 경도를 −180~180 범위로 맞춤
  if (lon > 180) lon -= 360
  if (lon < -180) lon += 360
  return { lat: declination, lon }
}

/** 황도 경사(지축 기울기, 도) */
const OBLIQUITY = 23.44
const RAD = Math.PI / 180

/** 황도 좌표(경도·위도, 도)를 적도 좌표(적경·적위, 도)로 바꿉니다 */
function eclipticToEquatorial(lambda: number, beta: number) {
  const l = lambda * RAD
  const b = beta * RAD
  const e = OBLIQUITY * RAD
  const ra = Math.atan2(
    Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e),
    Math.cos(l),
  )
  const dec = Math.asin(
    Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l),
  )
  return { ra: ra / RAD, dec: dec / RAD }
}

/**
 * 하늘(별자리)이 지구에 대해 돌아간 각(도). 그리니치 항성시에 해당합니다.
 * subsolarPoint와 같은 단순한 태양 모형(코사인 적위, 시각으로 정한 경도)에 맞춰
 * "태양의 적경 − 태양 직하점 경도"로 구해, 별 사이의 태양 위치와 지구의 낮밤이 어긋나지 않게 합니다
 */
export function siderealAngle(year: number): number {
  const doy = dayOfYear(year)
  // 동지(doy + 10 = 0)에 황경 270도, 1년에 360도 나아감
  const lambda = 270 + (360 / DAYS_PER_YEAR) * (doy + 10)
  const { ra } = eclipticToEquatorial(lambda, 0)
  return ra - subsolarPoint(year).lon
}

/** 적도 좌표(적경·적위, 도)의 천체가 지구 고정 좌표에서 어느 위경도 위에 있는지(그 방향). angle은 siderealAngle */
export function equatorialToLatLon(
  ra: number,
  dec: number,
  angle: number,
): LatLon {
  // 경도를 −180~180으로
  const lon = ((((ra - angle + 180) % 360) + 360) % 360) - 180
  return { lat: dec, lon }
}

/**
 * 달의 적도 좌표(도). 주된 섭동 항 몇 개만 쓴 근사(장 메이우스 「천문 계산」 47장을 줄인 것)라 오차는 1도 안팎입니다.
 * 위상은 따로 계산하지 않습니다: 장면에서 태양 방향으로 달을 비추면 저절로 차고 기웁니다
 */
export function moonEquatorial(year: number): { ra: number; dec: number } {
  // 2000년 1월 1일 12시(J2000)부터 지난 날 수
  const d =
    (decimalYearToDate(year).getTime() - Date.UTC(2000, 0, 1, 12)) / 86_400_000
  // 평균 황경 L, 평균 근점 이각 M, 승교점에서 잰 평균 이각 F, 평균 이각 D(달−태양), 태양 평균 근점 이각 Ms
  const L = 218.316 + 13.176396 * d
  const M = (134.963 + 13.064993 * d) * RAD
  const F = (93.272 + 13.22935 * d) * RAD
  const D = (297.85 + 12.190749 * d) * RAD
  const Ms = (357.529 + 0.98560028 * d) * RAD
  const lambda =
    L +
    6.289 * Math.sin(M) +
    1.274 * Math.sin(2 * D - M) +
    0.658 * Math.sin(2 * D) -
    0.186 * Math.sin(Ms)
  const beta = 5.128 * Math.sin(F)
  return eclipticToEquatorial(lambda, beta)
}

/** 북반구 계절을 숫자로: 하지 +1, 동지 −1, 춘분·추분은 0 근처. 계절에 따라 달라지는 효과(산불 등)에 씁니다 */
export function northernSeason(year: number): number {
  const doy = dayOfYear(year)
  return -Math.cos(((2 * Math.PI) / DAYS_PER_YEAR) * (doy + 10))
}

/** 계절 이름 키. `'a' | 'b'`는 유니온 타입으로 "이 넷 중 하나"라는 뜻입니다 */
export type SeasonKey = 'spring' | 'summer' | 'autumn' | 'winter'

/** 북반구 계절(3~5월 봄, 6~8월 여름, 9~11월 가을, 나머지 겨울). getUTCMonth()는 0부터 세므로 2가 3월입니다 */
export function seasonKey(year: number): SeasonKey {
  const month = decimalYearToDate(year).getUTCMonth()
  if (month >= 2 && month <= 4) return 'spring'
  if (month >= 5 && month <= 7) return 'summer'
  if (month >= 8 && month <= 10) return 'autumn'
  return 'winter'
}
