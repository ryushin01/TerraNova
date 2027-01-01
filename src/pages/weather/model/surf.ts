// 파도타기 어림: 먼바다의 파도가 해안에서 얼마나 높게 부서지는지와, 그날의 별점.

import type { LatLon } from '@/shared/lib'

const DEG = Math.PI / 180
/** 두 방위각이 벌어진 정도(0~180도) */
export const turnBetween = (a: number, b: number) =>
  Math.abs(((((a - b) % 360) + 540) % 360) - 180)

/**
 * 부서지는 파도의 높이(Komar & Gaughan 1973): 높이와 주기에서.
 * 해안과 비스듬히 들어오면 낮아지고, 뭍 쪽에서 오는 파도는 닿지 않음
 */
export function breaker(
  height: number,
  period: number,
  from: number,
  facing: number,
) {
  const turn = turnBetween(from, facing)
  if (turn >= 90) return 0
  return (
    0.39 *
    9.81 ** 0.2 *
    (period * height * height) ** 0.4 *
    Math.sqrt(Math.cos(turn * DEG))
  )
}

/** 바람이 뭍에서 바다로 불면(offshore) 파도 면이 깨끗함 */
export type WindSide = 'offshore' | 'onshore' | 'side'
export function windSide(from: number, facing: number): WindSide {
  const turn = turnBetween(from, facing)
  return turn > 120 ? 'offshore' : turn < 60 ? 'onshore' : 'side'
}

/** 0~5. 높이와 주기가 크게, 바닷바람이 깎음 */
export function stars(
  height: number,
  period: number,
  wind: number,
  side: WindSide,
) {
  if (height < 0.3) return 0
  const size = Math.min(3, 1 + (height - 0.3) * 1.6)
  const length = period >= 12 ? 2 : period >= 9 ? 1.2 : period >= 7 ? 0.5 : 0
  const blown = side === 'onshore' ? wind / 5 : side === 'side' ? wind / 9 : 0
  return Math.max(0, Math.min(5, Math.round(size + length - blown)))
}

/** 바다가 펼쳐진 쪽(방위각). spots는 둘레에서 파도 자료가 있는 곳들 */
export function shoreFacing(place: LatLon, spots: readonly LatLon[]) {
  let [east, north, total] = [0, 0, 0]
  for (const spot of spots) {
    const x = (spot.lon - place.lon) * Math.cos(place.lat * DEG)
    const y = spot.lat - place.lat
    const away = Math.hypot(x, y) || 1
    // 가까운 물일수록 크게 침
    const weight = 1 / Math.max(0.2, away) ** 2
    east += (x / away) * weight
    north += (y / away) * weight
    total += weight
  }
  // 사방이 바다면 어느 쪽이라 할 수 없음
  if (!total || Math.hypot(east, north) / total < 0.25) return undefined
  return (Math.atan2(east, north) / DEG + 360) % 360
}
