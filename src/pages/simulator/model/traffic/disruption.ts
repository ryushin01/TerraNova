// 재해가 운항에 미치는 규칙입니다: 어느 공항·항구가 닫히는지, 비행기가 어디를 피해 가는지, 언제 결항인지.
// 재해의 화면 효과와 같은 시간 창을 씁니다(화면 초와 시뮬레이션 시간 중 먼저 끝나는 쪽).
// 그래서 "화면에서 화산재가 사라졌는데 비행기는 아직 돌아간다" 같은 어긋남이 없습니다.

import { CITIES, getSite } from '../site/data'
import { ashRadiusKm } from '../world/engine'
import { ashCloud, solarFade } from '../world/fade'
import { cityStates } from '../world/selectors'
import type { SolarLevel, WorldState } from '../world/types'
import { DAYS_PER_YEAR, distanceKm } from '@/shared/lib'
import type { LatLon } from '@/shared/lib'
import type { FlightRoute, SeaLane } from './routes'
import {
  detourAround,
  makePath,
  nearestOnPath,
  peakLatitude,
  peakPoint,
} from './sphere'
import type { Path } from './sphere'

/** 피해야 하는 원 모양 구역(중심과 반지름) */
export interface Zone {
  center: LatLon
  radiusKm: number
}

/**
 * 지금의 운항 조건. 세계 상태에서 계산해 낸 값으로, 노선마다 이 조건을 보고 정상·우회·결항을 정합니다.
 * ReadonlySet은 읽기만 하는 집합입니다(받은 쪽이 add·delete를 못 하게)
 */
export interface TrafficConditions {
  /** 닫힌 공항(도시 id) */
  closedAirports: ReadonlySet<string>
  /** 닫힌 항구(도시 id) */
  closedPorts: ReadonlySet<string>
  /** 비행기가 비켜 가는 화산재 구역 */
  ash: Zone[]
  /** 배가 피하는 열대 저기압 구역 */
  storms: Zone[]
  /** 강한 태양 폭풍(G4 이상): 극항로를 남쪽으로 돌림 */
  polarReroute: boolean
  /** 태양 폭풍 중: 우주왕복선 발사를 미룸 */
  launchHold: boolean
}

/** 운항 조건을 계산하는 데 필요한 세계 상태의 필드만 고른 타입 */
export type TrafficWorld = Pick<
  WorldState,
  | 'year'
  | 'seaLevel'
  | 'structures'
  | 'eruptions'
  | 'tsunamis'
  | 'impacts'
  | 'quakes'
  | 'solarStorms'
  | 'storms'
>

/** 지진으로 닫힌 공항·항구가 다시 열리기까지: 화면 40초 또는 시뮬레이션 0.05년(약 18일) 중 먼저 끝나는 쪽 */
const QUAKE_CLOSURE = { seconds: 40, years: 0.05 }
/** 소행성 피해 도시가 닫혀 있는 시간: 화면 60초 또는 시뮬레이션 1년 */
const IMPACT_CLOSURE = { seconds: 60, years: 1 }
/** 쓰나미로 닫혀 있는 시간: 경보부터 마지막 도시에 도착한 뒤 30초까지(화면 1초 = 쓰나미 1시간) */
const TSUNAMI_CLOSURE = { afterArrivalSeconds: 30, years: 0.05 }
/** 화산재가 이보다 옅으면(5%) 비행기가 그대로 지나갑니다 */
const ASH_MIN_AMOUNT = 0.05
/** 극항로를 돌리게 하는 태양 폭풍 세기(G4 이상). 강한 폭풍은 극지방의 통신과 방사선에 영향을 줍니다 */
const POLAR_LEVELS: readonly SolarLevel[] = ['g4', 'g5', 'carrington']
/** 이 위도(도)보다 높이 지나는 노선을 극항로로 봅니다 */
export const POLAR_LIMIT_LAT = 60
/** 극항로를 남쪽으로 돌릴 때 지나가게 하는 위도(도) */
const POLAR_DETOUR_LAT = 50

/** 배가 피하는 열대 저기압의 반지름(km). 등급이 높을수록 넓습니다 */
export function stormRadiusKm(category: number): number {
  return 300 + 80 * category
}

/** 재해가 아직 "영향 중"인지: 화면 시간(seconds)과 시뮬레이션 시간(years) 둘 다 안 지났을 때만 true */
function within(
  startedAt: number,
  year: number,
  nowMs: number,
  seconds: number,
  stateYear: number,
  years: number,
): boolean {
  const age = Math.max(0, (nowMs - startedAt) / 1000)
  return age < seconds && stateYear - year < years
}

/** 세계 상태 → 지금의 운항 조건 */
export function trafficConditions(
  state: TrafficWorld,
  nowMs: number,
): TrafficConditions {
  // 닫힌 공항과 항구를 모을 집합. Set이라 같은 도시를 여러 재해가 닫아도 한 번만 들어갑니다
  const airports = new Set<string>()
  const ports = new Set<string>()
  const closeBoth = (id: string) => {
    airports.add(id)
    ports.add(id)
  }

  // 1) 해수면으로 잠긴 도시: 공항도 항구도 닫힘. Object.entries는 객체를 [키, 값] 쌍의 배열로 바꿉니다
  for (const [id, cityState] of Object.entries(cityStates(state)))
    if (cityState === 'flooded') closeBoth(id)

  // 2) 화산재: 구름 안의 공항은 닫고, 구름 구역은 비행기가 비켜 갑니다
  const ash: Zone[] = []
  for (const e of state.eruptions) {
    const volcano = getSite(e.volcanoId)
    const cloud = ashCloud(e, state.year, nowMs)
    if (!volcano || !cloud || cloud.amount < ASH_MIN_AMOUNT) continue
    // 화면의 구름은 몇 초에 걸쳐 퍼지지만, 비행기는 처음부터 "다 퍼졌을 때의 범위"를 피합니다(퍼지는 도중에 항로가 계속 바뀌지 않게)
    const zone = { center: volcano, radiusKm: ashRadiusKm(e.vei) }
    ash.push(zone)
    for (const city of CITIES)
      if (distanceKm(city, zone.center) < zone.radiusKm) airports.add(city.id)
  }

  // 3) 지진: 큰 피해를 입은 도시의 공항·항구
  for (const q of state.quakes)
    if (
      within(
        q.startedAt,
        q.year,
        nowMs,
        QUAKE_CLOSURE.seconds,
        state.year,
        QUAKE_CLOSURE.years,
      )
    )
      for (const impact of q.impacts)
        if (impact.outcome === 'severe') closeBoth(impact.cityId)

  // 4) 쓰나미: 큰 피해 도시는 둘 다, 작은 피해 도시는 항구만 닫음
  for (const t of state.tsunamis) {
    // 가장 늦게 도착하는 도시의 도착 시간(시간). Math.max(0, ...배열)은 배열이 비어도 0이 되게 합니다
    const lastArrival = Math.max(0, ...t.impacts.map((i) => i.arrivalHours))
    const seconds = lastArrival + TSUNAMI_CLOSURE.afterArrivalSeconds
    if (
      !within(
        t.startedAt,
        t.year,
        nowMs,
        seconds,
        state.year,
        TSUNAMI_CLOSURE.years,
      )
    )
      continue
    for (const impact of t.impacts) {
      if (impact.outcome === 'hit') closeBoth(impact.cityId)
      else if (impact.outcome === 'minor') ports.add(impact.cityId)
    }
  }

  // 5) 소행성: 영향 반경 안의 도시
  for (const i of state.impacts)
    if (
      within(
        i.startedAt,
        i.year,
        nowMs,
        IMPACT_CLOSURE.seconds,
        state.year,
        IMPACT_CLOSURE.years,
      )
    )
      for (const id of i.affectedCityIds) closeBoth(id)

  // 6) 열대 저기압: 아직 살아 있는 폭풍의 구역(배가 피함)
  const storms = state.storms
    .filter((s) => (state.year - s.bornYear) * DAYS_PER_YEAR < s.lifeDays)
    .map((s) => ({
      center: { lat: s.lat, lon: s.lon },
      radiusKm: stormRadiusKm(s.category),
    }))

  // 7) 태양 폭풍: 가장 최근 폭풍이 아직 보이는 동안만. `!!값`은 값을 참·거짓으로 바꿉니다
  const solar = state.solarStorms.at(-1)
  const solarActive = !!solar && solarFade(solar, state.year, nowMs) > 0

  return {
    closedAirports: airports,
    closedPorts: ports,
    ash,
    storms,
    polarReroute: solarActive && POLAR_LEVELS.includes(solar.level),
    launchHold: solarActive,
  }
}

/** 노선의 상태: 정상 · 우회 · 결항 */
export type FlightStatus = 'normal' | 'rerouted' | 'cancelled'
/** 우회·결항의 까닭: 공항이 닫힘 · 화산재 · 태양 폭풍 */
export type FlightCause = 'airport' | 'ash' | 'solar'

/** 한 노선의 운항 계획 */
export interface FlightPlan {
  status: FlightStatus
  /** 우회할 때 지나는 점 */
  via?: LatLon
  cause?: FlightCause
}

// 노선의 기본 경로를 기억해 두는 곳(캐시). 경로 계산은 값이 바뀌지 않으므로 한 번만 하면 됩니다
const flightPaths = new Map<string, Path>()

/** 노선의 양 끝 도시 좌표. 자료에 없는 도시면 바로 오류를 냅니다(조용히 넘어가면 원인을 찾기 어려움) */
export function routeEnds(route: FlightRoute): [LatLon, LatLon] {
  const from = getSite(route.from)
  const to = getSite(route.to)
  if (!from || !to) throw new Error(`없는 도시: ${route.id}`)
  return [from, to]
}

/** 노선의 기본 대권 경로. 처음 부를 때 만들어 Map에 넣고, 다음부터는 꺼내 씁니다(메모이제이션) */
export function routePath(route: FlightRoute): Path {
  let path = flightPaths.get(route.id)
  if (!path) {
    path = makePath(routeEnds(route))
    flightPaths.set(route.id, path)
  }
  return path
}

/** 경로가 화산재 구역 가운데 하나라도 지나는지 */
function crossesAsh(path: Path, ash: readonly Zone[]): boolean {
  return ash.some((zone) => nearestOnPath(path, zone.center).km < zone.radiusKm)
}

/** 우회로를 확정합니다. 우회로가 "다른" 화산재 구역에 걸리면 안전한 하늘길이 없는 것이므로 결항으로 바꿉니다 */
function divert(
  a: LatLon,
  b: LatLon,
  via: LatLon,
  cause: FlightCause,
  ash: readonly Zone[],
): FlightPlan {
  return crossesAsh(makePath([a, via, b]), ash)
    ? { status: 'cancelled', cause: 'ash' }
    : { status: 'rerouted', via, cause }
}

/** 한 노선의 운항 계획을 정합니다. 확인 순서: 공항이 닫혔나(결항) → 화산재에 걸리나(우회 또는 결항) → 극항로인데 강한 태양 폭풍인가(남쪽으로 우회) → 정상 */
export function flightPlan(
  route: FlightRoute,
  c: TrafficConditions,
): FlightPlan {
  if (c.closedAirports.has(route.from) || c.closedAirports.has(route.to))
    return { status: 'cancelled', cause: 'airport' }
  const [a, b] = routeEnds(route)
  const path = routePath(route)
  const zone = c.ash.find((z) => nearestOnPath(path, z.center).km < z.radiusKm)
  if (zone)
    return divert(
      a,
      b,
      detourAround(a, b, zone.center, zone.radiusKm),
      'ash',
      c.ash,
    )
  if (c.polarReroute && peakLatitude(path) > POLAR_LIMIT_LAT) {
    const peak = peakPoint(path)
    // 극에 가장 가까운 지점의 경도는 그대로 두고 위도만 50도로 내린 점을 지나게 합니다. Math.sign은 부호(+1 또는 −1): 남반구 극항로는 −50도
    const via = { lat: Math.sign(peak.lat) * POLAR_DETOUR_LAT, lon: peak.lon }
    return divert(a, b, via, 'solar', c.ash)
  }
  return { status: 'normal' }
}

// 바닷길 경로의 캐시
const lanePaths = new Map<string, Path>()

/** 바닷길의 경로(한 번 만들어 둠) */
export function lanePath(lane: SeaLane): Path {
  let path = lanePaths.get(lane.id)
  if (!path) {
    path = makePath(lane.waypoints, lane.loop)
    lanePaths.set(lane.id, path)
  }
  return path
}

/** 한 바닷길의 상태 */
export interface LaneStatus {
  /** 닫힌 기항지(도시 id) */
  closedPorts: string[]
  /** 열대 저기압이 바닷길 가까이 있음 */
  stormNear: boolean
}

/** 바닷길의 상태를 구합니다: 닫힌 기항지와, 열대 저기압이 가까운지 */
export function laneStatus(lane: SeaLane, c: TrafficConditions): LaneStatus {
  const path = lanePath(lane)
  return {
    closedPorts: lane.ports
      .filter((p) => c.closedPorts.has(p.cityId))
      .map((p) => p.cityId),
    stormNear: c.storms.some(
      (zone) => nearestOnPath(path, zone.center).km < zone.radiusKm,
    ),
  }
}
