// 위성·전투기 편대·함대의 움직임입니다.
// 위치와 속도는 "실제 단위"(km, 초, m/s)로 계산합니다. 그런데 실제 그대로 그리면 너무 느리고 너무 작아 보이지 않습니다.
// 그래서 보이게 키운 배율을 아래 DISPLAY 한 곳에 모으고, 화면의 "표시 배율" 안내와 문서에 같은 값을 그대로 밝힙니다.
// 배율을 여기저기 흩어 두면 계산과 안내가 어긋나므로, 반드시 이곳의 값만 씁니다(AGENTS.md 규칙).

import { kmToRadians } from '@/shared/lib'
import type { LatLon, Vec3 } from '@/shared/lib'
import { headingAt, makePath, pointAt } from '../traffic/sphere'
import type { Path } from '../traffic/sphere'
import type { Pose } from '../traffic/motion'
import {
  FLIGHT_FORMATIONS,
  blendOffsets,
  drillPhase,
  fleetSlots,
} from './formation'
import type {
  DrillPhase,
  FleetFormation,
  FlightFormation,
  Offset,
} from './formation'
import {
  EARTH_RADIUS_KM,
  MU_EARTH,
  displayRadius,
  orbitState,
  radiusOf,
  toScene,
} from './orbit'
import type { OrbitState } from './orbit'
import type { Satellite } from './satellites'
import type { Fleet, Flight, Racetrack } from './units'

/**
 * 화면 표시용 배율 모음(이 파일의 다른 곳과 화면 안내가 모두 이 값을 씀).
 * `as const`로 고정해 실수로 바꾸는 코드를 막습니다
 */
export const DISPLAY = {
  /** 화면 1초 = 실제 몇 초 */
  timeScale: { satellite: 120, air: 120, sea: 1800 },
  /** 대형·진형 간격을 실제보다 몇 배 벌려 그리는지 */
  formationSpread: 150,
  /** 진형 유지 시간과 바꾸는 시간 (화면 초) */
  drill: {
    air: { hold: 14, change: 4 },
    sea: { hold: 20, change: 5 },
  },
  /** 모형 길이 (지구 반지름 1 기준, 실제 길이 1m당) */
  modelPerMeter: { air: 0.002, sea: 0.0002 },
} as const

/**
 * 음속(m/s). 국제 표준 대기 모델(고도 11km 이하)에서 높이 올라갈수록 기온이 1km에 6.5도씩 내려가고, 음속은 기온의 제곱근에 비례합니다.
 * 식 √(γ·R·T): γ(1.4)는 공기의 비열비, R(287.05)은 공기의 기체 상수, T는 절대 온도(K)
 */
export function speedOfSound(altitudeKm: number): number {
  const T = 288.15 - 6.5 * Math.min(11, Math.max(0, altitudeKm))
  return Math.sqrt(1.4 * 287.05 * T)
}

/** 마하수(음속의 몇 배)와 고도 → 속도(m/s). 같은 마하 0.9라도 높은 곳에서는 음속이 낮아 실제 속도가 느립니다 */
export const machToMs = (mach: number, altitudeKm: number) =>
  mach * speedOfSound(altitudeKm)

/** 노트 → m/s. 1노트는 1시간에 1해리(1852m) */
export const KNOT_MS = 1852 / 3600

/** 항공기의 화면 고도(지구 반지름 1 기준). 기존 운항 전투기와 같은 배율: 고도 10km → 1.022. 그 아래는 배의 화면 고도 */
export const airRadius = (altitudeKm: number) => 1 + 0.0022 * altitudeKm
export const SEA_RADIUS = 1.002

/** 도 → 라디안 */
const DEG = Math.PI / 180

/** 한 지점에서 방위(bearing, 북쪽에서 시계 방향 도)로 거리(km)만큼 간 지점. 구면 삼각법의 "목적지 공식"입니다 */
export function destination(
  from: LatLon,
  bearingDeg: number,
  distanceKm: number,
): LatLon {
  // 지구본과 같은 반지름(평균 6,371km)으로 거리를 중심각으로 바꿈
  const d = kmToRadians(distanceKm)
  const b = bearingDeg * DEG
  const lat1 = from.lat * DEG
  const lon1 = from.lon * DEG
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b),
  )
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(b) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2),
    )
  return {
    lat: lat2 / DEG,
    lon: ((((lon2 / DEG + 180) % 360) + 360) % 360) - 180,
  }
}

/**
 * 경주로(운동장 트랙 모양: 직선 둘과 반원 둘)의 꼭짓점들. 시계 방향 고리이고 반원마다 segments칸으로 나눕니다.
 * 먼저 평평한 지역 좌표(km)로 모양을 만든 뒤, 꼭짓점마다 중심에서의 방위와 거리로 바꿔 지구 위에 얹습니다
 */
export function racetrackPoints(track: Racetrack, segments = 12): LatLon[] {
  const local: [number, number][] = []
  const half = track.straightKm / 2
  const r = track.turnKm
  // 지역 평면: y는 직선 방향(앞), x는 오른쪽. 첫 반복이 앞쪽 반원, 둘째가 뒤쪽 반원입니다
  for (let k = 0; k <= segments; k++) {
    const a = Math.PI - (k / segments) * Math.PI
    local.push([r * Math.cos(a), half + r * Math.sin(a)])
  }
  for (let k = 0; k <= segments; k++) {
    const a = -(k / segments) * Math.PI
    local.push([r * Math.cos(a), -half + r * Math.sin(a)])
  }
  // 지역 좌표 (x, y) → 중심에서의 거리와 방위 → 위도·경도
  return local.map(([x, y]) => {
    const dist = Math.hypot(x, y)
    const bearing = track.headingDeg + Math.atan2(x, y) / DEG
    return destination(track.center, bearing, dist)
  })
}

/** 경주로를 구 위의 경로로. 그 아래 pathKm은 경로 한 바퀴의 길이(km, 반원은 다각형으로 근사) */
export const trackPath = (track: Racetrack): Path =>
  makePath(racetrackPoints(track), true)
export const pathKm = (path: Path) => path.length / kmToRadians(1)

// ── 벡터 ── 내적, 정규화(길이를 1로), 외적
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
function normalize(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  v[0] /= l
  v[1] /= l
  v[2] /= l
  return v
}
function cross(a: Vec3, b: Vec3, out: Vec3): Vec3 {
  const x = a[1] * b[2] - a[2] * b[1]
  const y = a[2] * b[0] - a[0] * b[2]
  const z = a[0] * b[1] - a[1] * b[0]
  out[0] = x
  out[1] = y
  out[2] = z
  return out
}

// 계산 도중 쓰는 임시 벡터(매 프레임 새로 만들지 않음)
const sA: Vec3 = [0, 0, 0]
const sB: Vec3 = [0, 0, 0]
const sRight: Vec3 = [0, 0, 0]

// ── 위성 ──
// 궤도 계산 결과를 담아 두는 임시 객체
const orbitScratch: OrbitState = { position: [0, 0, 0], velocity: [0, 0, 0] }

/** 실제 시각 tSec의 위성 고도(km)와 속도(km/s). 정보 패널이 1초마다 읽어 보여 줍니다 */
export function satelliteNow(sat: Satellite, tSec: number) {
  const s = orbitState(sat.elements, tSec, orbitScratch)
  return {
    altitudeKm: radiusOf(s.position) - EARTH_RADIUS_KM,
    speedKms: radiusOf(s.velocity),
  }
}

/** 위성의 자세(화면 위치, 위쪽, 진행 방향)를 out에 씁니다 */
export function satellitePose(sat: Satellite, tSec: number, out: Pose): Pose {
  const s = orbitState(sat.elements, tSec, orbitScratch)
  const alt = radiusOf(s.position) - EARTH_RADIUS_KM
  toScene(s.position, tSec, displayRadius(alt), out.position)
  // 위쪽 = 지구 바깥 방향. Object.assign(out.up, out.position)은 배열의 칸을 복사합니다
  normalize(Object.assign(out.up, out.position))
  // 진행 방향: 10초 뒤의 위치를 구해 지금 위치에서 그쪽을 향하게 합니다(속도 벡터를 화면 좌표로 바꾸는 것보다 단순하고 로그 눈금에도 맞음)
  const ahead = orbitState(sat.elements, tSec + 10, {
    position: sA,
    velocity: sB,
  })
  toScene(
    ahead.position,
    tSec + 10,
    displayRadius(radiusOf(ahead.position) - EARTH_RADIUS_KM),
    out.forward,
  )
  for (let i = 0; i < 3; i++) out.forward[i] -= out.position[i]
  // 위쪽 성분을 빼 지표에 접하는 방향으로
  const d = dot(out.forward, out.up)
  for (let i = 0; i < 3; i++) out.forward[i] -= out.up[i] * d
  normalize(out.forward)
  out.scale = 1
  return out
}

/** 위성의 궤도 한 바퀴를 선으로 그릴 점들(화면 좌표). 지구 자전은 지금 시각에 고정해, 선이 지금 순간의 지구 위에 놓이게 합니다 */
export function orbitLine(sat: Satellite, tSec: number, out: Vec3[]): number {
  const n = Math.sqrt(MU_EARTH / sat.elements.aKm ** 3)
  const period = (2 * Math.PI) / n
  for (let k = 0; k < out.length; k++) {
    const t = tSec + (k / (out.length - 1)) * period
    const s = orbitState(sat.elements, t, orbitScratch)
    toScene(
      s.position,
      tSec,
      displayRadius(radiusOf(s.position) - EARTH_RADIUS_KM),
      out[k],
    )
  }
  return out.length
}

/**
 * ── 편대·함대 ──
 * 편대나 함대 하나가 움직이는 데 필요한 것을 모은 묶음. 편대와 함대를 같은 코드로 움직이려고 모양을 통일했습니다
 */
export interface Group {
  id: string
  path: Path
  /** 경로 한 바퀴 (km) */
  lapKm: number
  /** 속도 (m/s) */
  speedMs: number
  radius: number
  timeScale: number
  hold: number
  change: number
  /** 진형 이름 → 자리 */
  slotsOf: (formation: string) => Offset[]
  sequence: string[]
  /** 시각 0의 진행률 */
  start: number
}

/** 편대 → 움직임 묶음. index로 출발 위치를 서로 어긋나게 합니다(0.37씩) */
export function flightGroup(flight: Flight, index = 0): Group {
  const path = trackPath(flight.track)
  return {
    id: flight.id,
    path,
    lapKm: pathKm(path),
    speedMs: machToMs(flight.mach, flight.altitudeKm),
    radius: airRadius(flight.altitudeKm),
    timeScale: DISPLAY.timeScale.air,
    hold: DISPLAY.drill.air.hold,
    change: DISPLAY.drill.air.change,
    // 대형 이름으로 자리 표를 찾음
    slotsOf: (f) => FLIGHT_FORMATIONS[f as FlightFormation],
    sequence: flight.drill,
    start: (index * 0.37) % 1,
  }
}

/** 함대 → 움직임 묶음. 진형 자리는 배의 역할에 따라 계산해야 해서, 한 번 계산한 것을 Map에 기억해 둡니다(cache) */
export function fleetGroup(fleet: Fleet, index = 0): Group {
  const path = trackPath(fleet.track)
  const roles = fleet.ships.map((s) => s.role)
  const cache = new Map<string, Offset[]>()
  return {
    id: fleet.id,
    path,
    lapKm: pathKm(path),
    speedMs: fleet.knots * KNOT_MS,
    radius: SEA_RADIUS,
    timeScale: DISPLAY.timeScale.sea,
    hold: DISPLAY.drill.sea.hold,
    change: DISPLAY.drill.sea.change,
    slotsOf: (f) => {
      let slots = cache.get(f)
      if (!slots) {
        slots = fleetSlots(f as FleetFormation, roles)
        cache.set(f, slots)
      }
      return slots
    },
    sequence: fleet.drill,
    start: (index * 0.41) % 1,
  }
}

/** 화면 시각 → 경로 위 진행률(0~1). 실제 속도 × 화면 초 × 시간 압축 = 간 거리, 그것을 한 바퀴 길이로 나눈 나머지 */
export function groupProgress(group: Group, screenSec: number): number {
  const km = (group.speedMs * screenSec * group.timeScale) / 1000
  return (((group.start + km / group.lapKm) % 1) + 1) % 1
}

/** 그 묶음이 지금 어느 대형인지(바꾸는 중이면 진행률까지) */
export const groupDrill = (
  group: Group,
  screenSec: number,
): DrillPhase<string> =>
  drillPhase(group.sequence, group.hold, group.change, screenSec)

// groupPoses가 쓰는 임시 값들
const offsets: Offset[] = []
const gCenter: Vec3 = [0, 0, 0]
const gForward: Vec3 = [0, 0, 0]
/** 방향을 정할 때 앞뒤로 이만큼(120km의 중심각)을 봅니다. 경주로의 모서리에서 방향이 갑자기 튀지 않게 하려는 것 */
const SMOOTH_RAD = kmToRadians(120)

/** 묶음의 기준점(편대장·기준함의 자리)과 진행 방향(둘 다 단위 구 위) */
function guide(group: Group, screenSec: number, center: Vec3, forward: Vec3) {
  const s = groupProgress(group, screenSec)
  pointAt(group.path, s, center)
  const ds = SMOOTH_RAD / group.path.length
  // 조금 앞(a)과 조금 뒤(b)의 점을 이어 방향을 구합니다
  const a = pointAt(group.path, (s + ds) % 1, sA)
  const b = pointAt(group.path, (s - ds + 1) % 1, sB)
  for (let i = 0; i < 3; i++) forward[i] = a[i] - b[i]
  // 둘이 같은 점이면(경로가 너무 짧음) 그 자리의 접선을 대신 씀
  if (Math.hypot(...forward) < 1e-9) headingAt(group.path, s, forward)
  const d = dot(forward, center)
  for (let i = 0; i < 3; i++) forward[i] -= center[i] * d
  normalize(forward)
}

/** 대형의 자리마다 자세를 out에 채우고, 채운 수를 돌려줍니다 */
export function groupPoses(
  group: Group,
  screenSec: number,
  out: Pose[],
): number {
  const center = gCenter
  const forward = gForward
  guide(group, screenSec, center, forward)
  const phase = groupDrill(group, screenSec)
  // 지금 대형과 다음 대형 사이의 자리(바꾸는 중이 아니면 지금 대형 그대로)
  blendOffsets(
    group.slotsOf(phase.from),
    group.slotsOf(phase.to),
    phase.u,
    offsets,
  )
  // 오른쪽 방향 = 앞 × 위. 자리의 [오른쪽, 앞쪽] 거리를 이 두 방향으로 옮깁니다
  cross(forward, center, sRight)
  // 자리 거리 1m가 화면에서 차지하는 중심각(표시 배율을 곱함)
  const k = kmToRadians(DISPLAY.formationSpread / 1000)
  for (let n = 0; n < offsets.length && n < out.length; n++) {
    const [x, y] = offsets[n]
    const pose = out[n]
    for (let i = 0; i < 3; i++)
      pose.up[i] = center[i] + (sRight[i] * x + forward[i] * y) * k
    normalize(pose.up)
    for (let i = 0; i < 3; i++) pose.position[i] = pose.up[i] * group.radius
    const d = dot(forward, pose.up)
    for (let i = 0; i < 3; i++) pose.forward[i] = forward[i] - pose.up[i] * d
    normalize(pose.forward)
    pose.scale = 1
  }
  return Math.min(offsets.length, out.length)
}

/** 묶음의 기준점(단위 벡터). 카메라를 보내거나 위치 정보를 보여 줄 때 씁니다 */
export function groupCenter(group: Group, screenSec: number): Vec3 {
  return pointAt(group.path, groupProgress(group, screenSec), [0, 0, 0])
}

/** 묶음이 도는 경로를 선으로 그릴 점들(화면 좌표) */
export function groupLine(group: Group, out: Vec3[]): number {
  for (let k = 0; k < out.length; k++) {
    pointAt(group.path, k / (out.length - 1), out[k])
    for (let i = 0; i < 3; i++) out[k][i] *= group.radius
  }
  return out.length
}
