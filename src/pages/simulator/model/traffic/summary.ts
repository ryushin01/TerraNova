import { flightPlan, laneStatus } from './disruption'
import type { TrafficConditions } from './disruption'
import { CARGO_AIRFRAMES, FLIGHT_ROUTES, SEA_LANES, airframeOf } from './routes'

/** 화면 문구용 운항 요약 (항공기는 편, 배는 척) */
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

export function trafficSummary(c: TrafficConditions): TrafficSummary {
  let flights = 0
  let cargo = 0
  let rerouted = 0
  let cancelled = 0
  for (const route of FLIGHT_ROUTES) {
    if (CARGO_AIRFRAMES.includes(airframeOf(route))) cargo += route.planes
    else flights += route.planes
    const { status } = flightPlan(route, c)
    if (status === 'rerouted') rerouted += route.planes
    else if (status === 'cancelled') cancelled += route.planes
  }
  let ships = 0
  let waiting = 0
  for (const lane of SEA_LANES) {
    ships += lane.ships
    const status = laneStatus(lane, c)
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
