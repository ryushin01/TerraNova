// 지금 운항 상황을 숫자로 요약합니다(지구 아래의 "여객기 33편 · 화물기 4편 · 선박 11척" 줄).

import { flightPlan, laneStatus } from './disruption'
import type { TrafficConditions } from './disruption'
import { CARGO_AIRFRAMES, FLIGHT_ROUTES, SEA_LANES, airframeOf } from './routes'

/** 화면 글에 쓰는 운항 요약. 항공기는 "편", 배는 "척"으로 셉니다 */
export interface TrafficSummary {
  /** 여객기 (초대형 여객기 포함) */
  flights: number
  /** 화물기 (대형 화물기·초대형 수송기) */
  cargo: number
  /** 우회·결항은 여객기와 화물기를 함께 셈 */
  rerouted: number
  cancelled: number
  ships: number
  /** 기항지가 닫혔거나 태풍이 가까운 바닷길의 배 */
  waiting: number
  launchHold: boolean
}

/** 재해 조건(c)에서 노선마다 상태를 물어 세어 올립니다 */
export function trafficSummary(c: TrafficConditions): TrafficSummary {
  let flights = 0
  let cargo = 0
  let rerouted = 0
  let cancelled = 0
  for (const route of FLIGHT_ROUTES) {
    // 화물 기체면 화물기로, 아니면 여객기로 셈
    if (CARGO_AIRFRAMES.includes(airframeOf(route))) cargo += route.planes
    else flights += route.planes
    // 이 노선이 지금 정상인지, 우회인지, 결항인지
    const { status } = flightPlan(route, c)
    if (status === 'rerouted') rerouted += route.planes
    else if (status === 'cancelled') cancelled += route.planes
  }
  let ships = 0
  let waiting = 0
  for (const lane of SEA_LANES) {
    ships += lane.ships
    const status = laneStatus(lane, c)
    // 기항지가 닫혔거나 태풍이 가까우면 그 바닷길의 배는 모두 "대기"
    if (status.closedPorts.length > 0 || status.stormNear) waiting += lane.ships
  }
  return {
    flights,
    cargo,
    rerouted,
    cancelled,
    ships,
    waiting,
    launchHold: c.launchHold,
  }
}
