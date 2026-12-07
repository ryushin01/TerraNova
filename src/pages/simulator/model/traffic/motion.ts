// 비행기·배·전투기·우주왕복선의 움직임입니다.
//
// 원칙:
// - 시뮬레이션의 재생 속도와 상관없이 "화면 시간(실제 초)"으로 움직입니다. 10년 속도라고 비행기가 눈에 안 보이게 빨라지면 곤란하니까요.
// - 운항 조건(재해로 닫힌 공항 등)은 매 프레임이 아니라 0.25초마다 다시 계산합니다(계산이 무거움).
// - 이 파일은 "지금 어디에 어느 방향으로 있는가"(자세, Pose)와 꼬리의 점들만 계산합니다. 그리는 일은 ui/globe/Traffic.tsx가 합니다.
// - 상태 객체(PlaneState 등)는 매 프레임 "직접 고쳐" 씁니다. React 상태가 아니므로 불변성을 지킬 필요가 없고, 초당 60번 새 객체를 만들지 않아 끊김이 없습니다.
// 단위: 거리는 지구 중심각(라디안), 속도는 라디안/초. 지구 반지름이 1이므로 고도 0.018은 반지름의 1.8%입니다.

import { kmToRadians, latLonToVector3 } from '@/shared/lib'
import type { Vec3 } from '@/shared/lib'
import {
  flightPlan,
  lanePath,
  routeEnds,
  routePath,
  trafficConditions,
} from './disruption'
import type { FlightPlan, TrafficConditions, TrafficWorld } from './disruption'
import {
  FIGHTERS_PER_CARRIER,
  FLIGHT_ROUTES,
  LAUNCH_SITE,
  SEA_LANES,
} from './routes'
import type { FlightRoute, SeaLane } from './routes'
import { headingAt, makePath, pointAt } from './sphere'
import type { Path } from './sphere'

/** 고도(지구 반지름 1 기준). 실제보다 훨씬 높게 잡아 눈에 보이게 했습니다(구름층은 1.012). 순서대로 여객기, 전투기, 배, 우주왕복선 궤도 */
export const CRUISE_ALTITUDE = 0.018
export const FIGHTER_ALTITUDE = 0.022
export const SHIP_ALTITUDE = 0.002
export const ORBIT_ALTITUDE = 0.06

/** 여객기 속도(라디안/초). 인천→로스앤젤레스가 약 50초 걸리는 빠르기 */
const PLANE_SPEED = 0.03
/** 아주 짧은 노선(김포→제주)도 최소 이 시간(초)은 걸려 날게 합니다(순식간에 지나가면 안 보임) */
const MIN_FLIGHT_S = 12
/** 도착해서 다시 뜨기까지 땅에 머무는 시간(초) */
const GROUND_S = 4
/** 이륙·착륙 때 고도와 크기가 서서히 바뀌는 구간(라디안, 노선 길이의 25%까지) */
const CLIMB_RAD = 0.04
/** 결항으로 서서히 사라지거나 다시 나타나는 데 걸리는 시간(초) */
const FADE_S = 1
/** 우회 경로로 부드럽게 옮겨 가는 시간(초) */
const BLEND_S = 1.5
/** 배와 항공모함의 속도(라디안/초) */
const SHIP_SPEED = 0.005
const CARRIER_SPEED = 0.004
/** 바닷길 끝 항구에서 머무는 시간(초) */
const PORT_WAIT_S = 5
/** 닫힌 항구까지 이만큼(라디안, 약 320km) 남으면 앞바다에서 기다립니다 */
const PORT_HOLD_RAD = 0.05
/** 전투기가 항공모함 둘레를 도는 반지름(라디안, 약 190km)과 각속도(라디안/초) */
const FIGHTER_ORBIT_RAD = 0.03
const FIGHTER_RATE = 1.1
/** 편대에서 뒤따르는 전투기와의 간격(라디안) */
const FORMATION_GAP = 0.3
/** 꼬리(지나온 자취)의 길이(라디안): 비행기, 배 */
const PLANE_TRAIL_RAD = 0.035
const SHIP_TRAIL_RAD = 0.012
/** 운항 조건을 다시 계산하는 간격(ms) */
const CHECK_MS = 250

/** 우주왕복선의 단계별 시간(초)과 궤도 값. 단계: 발사대 대기 → 발사 → 궤도 → 착륙 → 활주로 */
const SHUTTLE = {
  pad: 8,
  launch: 7,
  landing: 7,
  runway: 3,
  /** 궤도 각속도 (라디안/초) */
  orbitRate: 0.3,
  laps: 2,
  /** 발사·착륙하며 지나는 궤도 각도 (라디안) */
  launchArc: 0.35,
  landingArc: 0.5,
  /** 이때까지 외부 탱크·부스터를 단 채로 (발사 진행률) */
  separation: 0.85,
}

/** 자세: 3D 모형을 놓을 위치와 방향, 크기. 화면 층이 이 값으로 모형을 놓습니다 */
export interface Pose {
  position: Vec3
  /** 진행 방향 (단위 벡터) */
  forward: Vec3
  /** 위쪽 (단위 벡터) */
  up: Vec3
  /** 0이면 숨김, 1이면 다 보임 */
  scale: number
}

/** 새 자세 객체를 만듭니다. 화면 층이 처음에 한 번 만들어 두고, 매 프레임 같은 객체에 값을 덮어씁니다 */
export const newPose = (): Pose => ({
  position: [0, 0, 0],
  forward: [0, 0, 1],
  up: [0, 1, 0],
  scale: 0,
})

/** 여객기 한 대의 상태 */
export interface PlaneState {
  route: FlightRoute
  /** 왕복 주기 안 위치 (초) */
  phase: number
  /** 한쪽 비행 시간 (초) */
  flight: number
  /** 지금 경로 (출발 → 도착 방향) */
  path: Path
  /** 우회로 바뀌기 전 경로 (옮겨 가는 동안) */
  prev: Path | null
  // blend: 옛 경로에서 새 경로로 옮겨 간 정도(0~1). viaKey: 지금 우회 지점을 글자로 적은 것(우회가 바뀌었는지 비교용)
  blend: number
  viaKey: string
  cancelled: boolean
  /** 결항이 풀려도 다음 이륙 전까지 숨김 */
  waitTakeoff: boolean
  // 보이는 정도(0~1). 결항이면 0으로, 풀리면 1로 서서히 바뀝니다
  visible: number
}

/** 배 한 척의 상태 */
export interface ShipState {
  lane: SeaLane
  path: Path
  /** 바닷길 위 위치 (길이 비율) */
  s: number
  dir: 1 | -1
  /** 항구에서 남은 대기 시간 (초) */
  wait: number
  /** 태풍·닫힌 항구 때문에 서 있거나 비키는 중 */
  holding: boolean
  // 기항지들의 바닷길 위 위치(비율)
  portS: { cityId: string; s: number }[]
}

/** 전투기 한 대의 상태 */
export interface FighterState {
  /** 위를 도는 항공모함 (ships 번호) */
  carrier: number
  /** 편대 안 순서 */
  slot: number
}

/** 우주왕복선의 단계 */
export type ShuttlePhase = 'pad' | 'launch' | 'orbit' | 'landing' | 'runway'

/** 우주왕복선의 상태 */
export interface ShuttleState {
  phase: ShuttlePhase
  /** 단계 안 경과 시간 (초) */
  t: number
}

/** 운항 전체의 상태. 화면 층이 하나 만들어 들고 있습니다 */
export interface Traffic {
  planes: PlaneState[]
  ships: ShipState[]
  fighters: FighterState[]
  shuttle: ShuttleState
  fighterAngle: number
  conditions: TrafficConditions
  /** 태풍 중심(단위 벡터)과 반지름(라디안) */
  stormZones: { v: Vec3; r: number }[]
  /** 다음에 운항 조건을 다시 볼 시각 (ms) */
  checkAt: number
}

/**
 * ── 벡터 ──────────────────────────────────────────────
 * 외적(두 벡터에 수직인 벡터)을 out에 씁니다
 */
function cross(a: Vec3, b: Vec3, out: Vec3): Vec3 {
  const x = a[1] * b[2] - a[2] * b[1]
  const y = a[2] * b[0] - a[0] * b[2]
  const z = a[0] * b[1] - a[1] * b[0]
  out[0] = x
  out[1] = y
  out[2] = z
  return out
}

/** 내적 */
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** 길이를 1로 맞춤. 길이가 0이면 1로 나눠(|| 1) 그대로 둡니다 */
function normalize(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  v[0] /= l
  v[1] /= l
  v[2] /= l
  return v
}

/** out = v × k. out과 v가 같은 배열이어도 됩니다 */
function setScaled(out: Vec3, v: Vec3, k: number): Vec3 {
  out[0] = v[0] * k
  out[1] = v[1] * k
  out[2] = v[2] * k
  return out
}

/** 두 단위 벡터 사이의 중심각 */
function arc(a: Vec3, b: Vec3): number {
  return Math.acos(Math.min(1, Math.max(-1, dot(a, b))))
}

/** forward에서 up 방향 성분을 빼, 지표에 접하는 방향으로 만듭니다(모형의 머리가 땅을 파고들거나 하늘로 들리지 않게) */
function tangent(forward: Vec3, up: Vec3): Vec3 {
  const d = dot(forward, up)
  forward[0] -= up[0] * d
  forward[1] -= up[1] * d
  forward[2] -= up[2] * d
  return normalize(forward)
}

/** 부드러운 계단(smoothstep): 0에서 1로 가되 처음과 끝이 완만합니다. 움직임이 뚝뚝 끊기지 않게 하는 흔한 식 */
const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

// 계산 도중 쓰는 임시 벡터. 매 프레임 새 배열을 만들지 않도록 모듈에 세 개를 두고 돌려 씁니다
const scratchA: Vec3 = [0, 0, 0]
const scratchB: Vec3 = [0, 0, 0]
const scratchC: Vec3 = [0, 0, 0]

/**
 * ── 만들기 ─────────────────────────────────────────────
 * 재해가 없을 때의 운항 조건(처음 값)
 */
const CALM: TrafficConditions = {
  closedAirports: new Set(),
  closedPorts: new Set(),
  ash: [],
  storms: [],
  polarReroute: false,
  launchHold: false,
}

/** 운항 상태를 처음 만듭니다: 노선마다 비행기를, 바닷길마다 배를, 항공모함마다 전투기를 놓습니다 */
export function createTraffic(): Traffic {
  const planes: PlaneState[] = []
  FLIGHT_ROUTES.forEach((route, r) => {
    const path = routePath(route)
    // 한쪽 방향 비행 시간(초)과 왕복 주기
    const flight = Math.max(MIN_FLIGHT_S, path.length / PLANE_SPEED)
    const cycle = 2 * (flight + GROUND_S)
    for (let k = 0; k < route.planes; k++) {
      // 출발 시각을 서로 어긋나게: 노선마다 0.618(황금비)씩 밀면 고르게 흩어지고, 같은 노선의 비행기는 주기를 대수로 나눠 벌립니다
      const offset = (r * 0.618 + k / route.planes) % 1
      planes.push({
        route,
        phase: cycle * offset,
        flight,
        path,
        prev: null,
        blend: 1,
        viaKey: '',
        cancelled: false,
        waitTakeoff: false,
        visible: 1,
      })
    }
  })

  const ships: ShipState[] = []
  for (const lane of SEA_LANES) {
    const path = lanePath(lane)
    const portS = lane.ports.map((p) => ({
      cityId: p.cityId,
      // 기항지 꼭짓점까지의 누적 길이 ÷ 전체 길이 = 바닷길 위 위치(비율)
      s: path.cumulative[p.at] / path.length,
    }))
    for (let k = 0; k < lane.ships; k++)
      ships.push({
        lane,
        path,
        // 배들을 바닷길에 고르게 놓고, 번갈아 반대 방향으로 가게 합니다
        s: k / lane.ships,
        dir: k % 2 === 0 ? 1 : -1,
        wait: 0,
        holding: false,
        portS,
      })
  }

  const fighters: FighterState[] = []
  ships.forEach((ship, index) => {
    if (ship.lane.kind !== 'carrier') return
    for (let slot = 0; slot < FIGHTERS_PER_CARRIER; slot++)
      fighters.push({ carrier: index, slot })
  })

  return {
    planes,
    ships,
    fighters,
    // 우주왕복선은 궤도를 도는 중간부터 시작(처음 화면에서 바로 보이게)
    shuttle: { phase: 'orbit', t: 8 },
    fighterAngle: 0,
    conditions: CALM,
    stormZones: [],
    checkAt: 0,
  }
}

// ── 움직이기 ───────────────────────────────────────────
// 새 운항 조건을 받아 비행기마다 결항·우회를 반영합니다(0.25초마다)
function applyConditions(traffic: Traffic, c: TrafficConditions) {
  traffic.conditions = c
  // 태풍 구역을 계산하기 쉬운 모양(단위 벡터와 라디안)으로 미리 바꿔 둠
  traffic.stormZones = c.storms.map((zone) => ({
    v: latLonToVector3(zone.center),
    r: kmToRadians(zone.radiusKm),
  }))
  // 같은 노선의 비행기는 계획이 같으므로 노선마다 한 번만 계산
  const plans = new Map<string, FlightPlan>()
  for (const plane of traffic.planes) {
    let plan = plans.get(plane.route.id)
    if (!plan) {
      plan = flightPlan(plane.route, c)
      plans.set(plane.route.id, plan)
    }
    plane.cancelled = plan.status === 'cancelled'
    // 결항이 되면 "다음 이륙 전까지 숨김"도 함께 켬(결항이 풀려도 하늘 한가운데서 불쑥 나타나지 않게)
    if (plane.cancelled) plane.waitTakeoff = true
    const key = plan.via
      ? `${plan.via.lat.toFixed(3)},${plan.via.lon.toFixed(3)}`
      : ''
    // 우회 지점이 그대로면 경로를 바꿀 필요 없음
    if (key === plane.viaKey) continue
    // 우회가 생겼거나 바뀌었거나 풀렸음: 지금 경로를 옛 경로로 두고 새 경로로 서서히 옮겨 갑니다
    const [a, b] = routeEnds(plane.route)
    plane.prev = plane.path
    plane.path = plan.via ? makePath([a, plan.via, b]) : routePath(plane.route)
    plane.blend = 0
    plane.viaKey = key
  }
}

/** 비행기가 지금 왕복 주기의 어디인지: 날고 있는지, 가는 길(0)인지 오는 길(1)인지, 경로 위 비율 */
function legAt(plane: PlaneState): { flying: boolean; leg: 0 | 1; s: number } {
  const { phase, flight } = plane
  if (phase < flight) return { flying: true, leg: 0, s: phase / flight }
  if (phase < flight + GROUND_S) return { flying: false, leg: 0, s: 1 }
  if (phase < 2 * flight + GROUND_S)
    return { flying: true, leg: 1, s: 1 - (phase - flight - GROUND_S) / flight }
  return { flying: false, leg: 1, s: 0 }
}

/** 비행기 한 대를 dt초만큼 진행합니다 */
function stepPlane(plane: PlaneState, dt: number) {
  if (dt <= 0) {
    // 동작 줄이기(dt가 0): 움직이지 않습니다. 대신 결항·우회는 바로 반영합니다(다음 이륙이 오지 않으므로 기다릴 수 없음)
    plane.waitTakeoff = plane.cancelled
    plane.visible = plane.cancelled ? 0 : 1
    plane.blend = 1
    return
  }
  const before = legAt(plane)
  plane.phase = (plane.phase + dt) % (2 * (plane.flight + GROUND_S))
  const after = legAt(plane)
  // 방금 이륙했는지: 날기 시작했거나 가는 길·오는 길이 바뀜
  const tookOff = after.flying && (!before.flying || after.leg !== before.leg)
  if (tookOff && !plane.cancelled) plane.waitTakeoff = false
  // 보여야 하는 정도를 향해 조금씩 다가감
  const target = plane.cancelled || plane.waitTakeoff ? 0 : 1
  const step = dt / FADE_S
  plane.visible =
    plane.visible < target
      ? Math.min(target, plane.visible + step)
      : Math.max(target, plane.visible - step)
  if (plane.blend < 1) plane.blend = Math.min(1, plane.blend + dt / BLEND_S)
}

/** 바닷길 위 위치를 delta만큼 옮긴 값. 고리는 0~1을 돌고(음수도 처리), 아니면 0~1로 자릅니다 */
function shifted(ship: ShipState, delta: number): number {
  const s = ship.s + delta
  return ship.lane.loop ? ((s % 1) + 1) % 1 : Math.min(1, Math.max(0, s))
}

/** 배를 delta만큼 옮깁니다. 고리가 아닌 바닷길은 끝에 닿으면 방향을 바꾸고 항구에서 잠시 머뭅니다 */
function move(ship: ShipState, delta: number) {
  if (ship.lane.loop) {
    ship.s = shifted(ship, delta)
    return
  }
  ship.s += delta
  if (ship.s >= 1) {
    ship.s = 1
    ship.dir = -1
    ship.wait = PORT_WAIT_S
  } else if (ship.s <= 0) {
    ship.s = 0
    ship.dir = 1
    ship.wait = PORT_WAIT_S
  }
}

/** direction(+1 또는 −1) 쪽으로 가장 가까운 다음 기항지 */
function nextPort(ship: ShipState, direction: number) {
  let best: { cityId: string; s: number } | null = null
  for (const port of ship.portS) {
    const ahead =
      direction > 0 ? port.s > ship.s + 1e-6 : port.s < ship.s - 1e-6
    if (!ahead) continue
    if (!best || (direction > 0 ? port.s < best.s : port.s > best.s))
      best = port
  }
  return best
}

/**
 * 바닷길을 따라 delta만큼 옮겨도 되는지.
 * - 어느 태풍이든 그 반경 안으로 "더 들어가는" 움직임은 안 됨(이미 안에 있어도 멀어지는 쪽은 됨)
 * - 닫힌 기항지에는 정해진 거리보다 가까이 가거나 지나치면 안 됨
 */
function canMove(
  ship: ShipState,
  traffic: Traffic,
  here: Vec3,
  delta: number,
): boolean {
  const s = shifted(ship, delta)
  const next = pointAt(ship.path, s, scratchB)
  for (const zone of traffic.stormZones) {
    const after = arc(next, zone.v)
    if (after < zone.r && after < arc(here, zone.v)) return false
  }
  const port = nextPort(ship, Math.sign(delta))
  if (port && traffic.conditions.closedPorts.has(port.cityId)) {
    const passed = delta > 0 ? s >= port.s : s <= port.s
    if (passed || Math.abs(port.s - s) * ship.path.length < PORT_HOLD_RAD)
      return false
  }
  return true
}

/** delta만큼 옮긴 자리에서 가장 가까운 태풍 가장자리까지의 여유(라디안, 태풍 안이면 음수) */
function clearance(ship: ShipState, traffic: Traffic, delta: number): number {
  const at = pointAt(ship.path, shifted(ship, delta), scratchC)
  let min = Infinity
  for (const zone of traffic.stormZones)
    min = Math.min(min, arc(at, zone.v) - zone.r)
  return min
}

/** 배 한 척을 dt초만큼 진행합니다 */
function stepShip(ship: ShipState, traffic: Traffic, dt: number) {
  if (dt <= 0) return
  ship.holding = false
  if (ship.wait > 0) {
    ship.wait = Math.max(0, ship.wait - dt)
    return
  }
  const speed = ship.lane.kind === 'carrier' ? CARRIER_SPEED : SHIP_SPEED
  // 이번에 갈 거리를 바닷길 위 비율로
  const ds = (speed / ship.path.length) * dt
  const here = pointAt(ship.path, ship.s, scratchA)
  if (traffic.stormZones.some((zone) => arc(here, zone.v) < zone.r)) {
    // 태풍 반경 안이면: 바닷길을 따라 태풍에서 더 멀어지는 쪽부터 가 보고, 안전한 쪽이 없으면 그 자리에서 기다립니다
    ship.holding = true
    const forward = clearance(ship, traffic, ds)
    const back = clearance(ship, traffic, -ds)
    for (const delta of forward >= back ? [ds, -ds] : [-ds, ds])
      if (canMove(ship, traffic, here, delta)) {
        move(ship, delta)
        return
      }
    return
  }
  if (canMove(ship, traffic, here, ship.dir * ds)) move(ship, ship.dir * ds)
  else ship.holding = true
}

/** 발사대의 위쪽(지구 바깥 방향)과 동쪽. 우주왕복선은 발사장에서 정동쪽으로 떠나는 대권 궤도를 돕니다 */
const PAD_UP = latLonToVector3(LAUNCH_SITE)
const PAD_EAST = normalize(cross([0, 1, 0], PAD_UP, [0, 0, 0]))
/** 궤도를 정해진 바퀴 수만큼 돌고 착륙을 시작하는 각도 */
const DEORBIT_ANGLE = 2 * Math.PI * SHUTTLE.laps - SHUTTLE.landingArc

/** 우주왕복선을 dt초만큼 진행합니다. 태양 폭풍 중(hold)에는 발사대에서 떠나지 않습니다(발사 보류) */
function stepShuttle(shuttle: ShuttleState, hold: boolean, dt: number) {
  if (dt <= 0) return
  if (shuttle.phase === 'pad' && hold) return
  shuttle.t += dt
  // 다음 단계로 넘어가며 단계 안 시계를 0으로
  const next = (phase: ShuttlePhase) => {
    shuttle.phase = phase
    shuttle.t = 0
  }
  switch (shuttle.phase) {
    case 'pad':
      if (shuttle.t >= SHUTTLE.pad) next('launch')
      break
    case 'launch':
      if (shuttle.t >= SHUTTLE.launch) next('orbit')
      break
    case 'orbit':
      if (SHUTTLE.launchArc + SHUTTLE.orbitRate * shuttle.t >= DEORBIT_ANGLE)
        next('landing')
      break
    case 'landing':
      if (shuttle.t >= SHUTTLE.landing) next('runway')
      break
    case 'runway':
      if (shuttle.t >= SHUTTLE.runway) next('pad')
      break
  }
}

/** 운항 전체를 dt초만큼 진행합니다(dt가 0이면 멈춰 있음). 화면 층이 매 프레임 부릅니다 */
export function stepTraffic(
  traffic: Traffic,
  world: TrafficWorld,
  nowMs: number,
  dt: number,
) {
  if (nowMs >= traffic.checkAt) {
    applyConditions(traffic, trafficConditions(world, nowMs))
    traffic.checkAt = nowMs + CHECK_MS
  }
  for (const plane of traffic.planes) stepPlane(plane, dt)
  for (const ship of traffic.ships) stepShip(ship, traffic, dt)
  if (dt > 0) traffic.fighterAngle += FIGHTER_RATE * dt
  stepShuttle(traffic.shuttle, traffic.conditions.launchHold, dt)
}

/**
 * ── 자세와 꼬리 ────────────────────────────────────────
 * 이륙·착륙 구간에서 0 → 1로 변하는 값. 고도와 모형 크기에 함께 써서, 공항에서 작게 떠올라 순항 고도에서 다 커지게 합니다
 */
function climb(plane: PlaneState, s: number): number {
  const span = Math.min(0.25, CLIMB_RAD / plane.path.length)
  return smooth(Math.min(s, 1 - s) / span)
}

/** 여객기 경로 위 비율 s 지점. 우회로로 옮겨 가는 중이면 옛 경로와 새 경로 사이의 점입니다 */
function planePoint(plane: PlaneState, s: number, out: Vec3): Vec3 {
  const target = pointAt(plane.path, s, scratchB)
  if (plane.prev && plane.blend < 1) {
    const from = pointAt(plane.prev, s, scratchC)
    const e = smooth(plane.blend)
    out[0] = from[0] + (target[0] - from[0]) * e
    out[1] = from[1] + (target[1] - from[1]) * e
    out[2] = from[2] + (target[2] - from[2]) * e
    normalize(out)
  } else {
    out[0] = target[0]
    out[1] = target[1]
    out[2] = target[2]
  }
  return setScaled(out, out, 1 + CRUISE_ALTITUDE * climb(plane, s))
}

/** 여객기의 자세를 out에 씁니다 */
export function planePose(plane: PlaneState, out: Pose): Pose {
  const { flying, leg, s } = legAt(plane)
  planePoint(plane, s, out.position)
  normalize(setScaled(out.up, out.position, 1))
  const heading = headingAt(plane.path, s, out.forward)
  if (plane.prev && plane.blend < 1) {
    const from = headingAt(plane.prev, s, scratchA)
    const e = smooth(plane.blend)
    heading[0] = from[0] + (heading[0] - from[0]) * e
    heading[1] = from[1] + (heading[1] - from[1]) * e
    heading[2] = from[2] + (heading[2] - from[2]) * e
  }
  // 돌아오는 길이면 진행 방향을 뒤집음
  if (leg === 1) setScaled(heading, heading, -1)
  tangent(heading, out.up)
  out.scale = flying ? plane.visible * climb(plane, s) : 0
  return out
}

/** 여객기 꼬리의 점들을 머리부터 out에 채우고, 채운 개수를 돌려줍니다(숨겨져 있으면 0) */
export function planeTrail(plane: PlaneState, out: Vec3[]): number {
  const { flying, leg, s } = legAt(plane)
  if (!flying || plane.visible <= 0 || out.length === 0) return 0
  const step = PLANE_TRAIL_RAD / plane.path.length / Math.max(1, out.length - 1)
  const behind = leg === 0 ? -1 : 1
  let count = 0
  for (let k = 0; k < out.length; k++) {
    const at = s + behind * k * step
    if (at < 0 || at > 1) break
    planePoint(plane, at, out[k])
    count++
  }
  return count
}

/** 배의 자세 */
export function shipPose(ship: ShipState, out: Pose): Pose {
  pointAt(ship.path, ship.s, out.up)
  setScaled(out.position, out.up, 1 + SHIP_ALTITUDE)
  headingAt(ship.path, ship.s, out.forward)
  if (ship.dir < 0) setScaled(out.forward, out.forward, -1)
  tangent(out.forward, out.up)
  out.scale = 1
  return out
}

/** 배 뒤 물결의 점들(서 있거나 항구에 있으면 0) */
export function shipTrail(ship: ShipState, out: Vec3[]): number {
  if (ship.wait > 0 || ship.holding || out.length === 0) return 0
  const step = SHIP_TRAIL_RAD / ship.path.length / Math.max(1, out.length - 1)
  let count = 0
  for (let k = 0; k < out.length; k++) {
    const at = ship.s - ship.dir * k * step
    if (!ship.lane.loop && (at < 0 || at > 1)) break
    pointAt(ship.path, ship.lane.loop ? ((at % 1) + 1) % 1 : at, out[k])
    setScaled(out[k], out[k], 1 + SHIP_ALTITUDE)
    count++
  }
  return count
}

/**
 * 전투기의 자리. 항공모함 둘레를 편대로 돕니다. angleBack만큼 "지나온" 자리도 구할 수 있어 꼬리에 씁니다.
 * 항공모함 위치(center)와 거기서 서로 수직인 두 방향(e1, e2)으로 원을 그립니다
 */
function fighterPoint(
  traffic: Traffic,
  index: number,
  angleBack: number,
  out: Vec3,
  forward?: Vec3,
): Vec3 {
  const fighter = traffic.fighters[index]
  const ship = traffic.ships[fighter.carrier]
  const center = pointAt(ship.path, ship.s, scratchA)
  const e1 = headingAt(ship.path, ship.s, scratchB)
  const e2 = normalize(cross(center, e1, scratchC))
  const theta = traffic.fighterAngle - fighter.slot * FORMATION_GAP - angleBack
  const r = FIGHTER_ORBIT_RAD + fighter.slot * 0.003
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  const cr = Math.cos(r)
  const sr = Math.sin(r)
  for (let i = 0; i < 3; i++)
    out[i] = center[i] * cr + (e1[i] * cos + e2[i] * sin) * sr
  normalize(out)
  if (forward)
    for (let i = 0; i < 3; i++) forward[i] = -e1[i] * sin + e2[i] * cos
  return setScaled(out, out, 1 + FIGHTER_ALTITUDE)
}

/** 전투기의 자세 */
export function fighterPose(traffic: Traffic, index: number, out: Pose): Pose {
  fighterPoint(traffic, index, 0, out.position, out.forward)
  normalize(setScaled(out.up, out.position, 1))
  tangent(out.forward, out.up)
  out.scale = 1
  return out
}

/** 전투기 꼬리의 점들 */
export function fighterTrail(
  traffic: Traffic,
  index: number,
  out: Vec3[],
): number {
  for (let k = 0; k < out.length; k++)
    fighterPoint(traffic, index, k * 0.06, out[k])
  return out.length
}

/** 궤도 위의 한 점과 진행 방향. a는 궤도를 따라 돈 각, r은 지구 중심에서의 거리, (dr, da)는 반지름·각 방향의 속도 비율 */
function orbitPoint(a: number, r: number, dr: number, da: number, pose: Pose) {
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  for (let i = 0; i < 3; i++) {
    const radial = PAD_UP[i] * cos + PAD_EAST[i] * sin
    const along = -PAD_UP[i] * sin + PAD_EAST[i] * cos
    pose.position[i] = radial * r
    pose.up[i] = radial
    pose.forward[i] = radial * dr + along * r * da
  }
  normalize(pose.forward)
  // 모형의 "위쪽"은 지구 바깥 방향에서 진행 방향 성분을 뺀 것. 수직으로 오를 때는 둘이 같아져 정할 수 없으므로 서쪽으로 둡니다
  const d = dot(pose.up, pose.forward)
  for (let i = 0; i < 3; i++) pose.up[i] -= pose.forward[i] * d
  if (Math.hypot(...pose.up) < 1e-6) setScaled(pose.up, PAD_EAST, -1)
  normalize(pose.up)
}

/**
 * 우주왕복선의 자세와 겉모습.
 * stacked면 외부 탱크·부스터를 단 모습(위치는 맨 아래), 아니면 궤도선만(위치는 가운데). flame은 분사 불꽃의 세기(0~1)
 */
export function shuttlePose(
  shuttle: ShuttleState,
  out: Pose,
): { pose: Pose; stacked: boolean; flame: number } {
  out.scale = 1
  switch (shuttle.phase) {
    case 'pad':
      setScaled(out.position, PAD_UP, 1.0005)
      setScaled(out.forward, PAD_UP, 1)
      setScaled(out.up, PAD_EAST, -1)
      return { pose: out, stacked: true, flame: 0 }
    // 발사: 처음엔 수직으로 천천히, 점점 옆으로 누우며 빨라집니다(각은 u², 고도는 1 − (1−u)²)
    case 'launch': {
      const u = Math.min(1, shuttle.t / SHUTTLE.launch)
      const a = SHUTTLE.launchArc * u * u
      const r = 1 + ORBIT_ALTITUDE * (1 - (1 - u) ** 2)
      orbitPoint(
        a,
        r,
        2 * ORBIT_ALTITUDE * (1 - u),
        2 * SHUTTLE.launchArc * u,
        out,
      )
      const stacked = u < SHUTTLE.separation
      return { pose: out, stacked, flame: stacked ? 1 - 0.3 * u : 0 }
    }
    case 'orbit': {
      const a = SHUTTLE.launchArc + SHUTTLE.orbitRate * shuttle.t
      orbitPoint(a, 1 + ORBIT_ALTITUDE, 0, 1, out)
      return { pose: out, stacked: false, flame: 0 }
    }
    // 착륙: 고도를 (1−u)²로 낮춰 끝에 살며시 닿게
    case 'landing': {
      const u = Math.min(1, shuttle.t / SHUTTLE.landing)
      const a = DEORBIT_ANGLE + SHUTTLE.landingArc * u
      const r = 1 + ORBIT_ALTITUDE * (1 - u) ** 2
      orbitPoint(a, r, -2 * ORBIT_ALTITUDE * (1 - u), SHUTTLE.landingArc, out)
      return { pose: out, stacked: false, flame: 0 }
    }
    case 'runway':
      setScaled(out.position, PAD_UP, 1.0008)
      setScaled(out.forward, PAD_EAST, 1)
      setScaled(out.up, PAD_UP, 1)
      return { pose: out, stacked: false, flame: 0 }
  }
}

// shuttleTrail이 계산에 쓰는 임시 자세
const trailPose = newPose()

/** 발사할 때 남는 분사 연기의 점들(발사 중이 아니면 0) */
export function shuttleTrail(shuttle: ShuttleState, out: Vec3[]): number {
  if (shuttle.phase !== 'launch') return 0
  const pose = trailPose
  const u = Math.min(1, shuttle.t / SHUTTLE.launch)
  let count = 0
  for (let k = 0; k < out.length; k++) {
    const at = u - k * 0.05
    if (at < 0) break
    const a = SHUTTLE.launchArc * at * at
    const r = 1 + ORBIT_ALTITUDE * (1 - (1 - at) ** 2)
    orbitPoint(a, r, 1, 1, pose)
    out[k][0] = pose.position[0]
    out[k][1] = pose.position[1]
    out[k][2] = pose.position[2]
    count++
  }
  return count
}
