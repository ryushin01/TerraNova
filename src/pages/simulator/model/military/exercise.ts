import { distanceKm, latLonToVector3, subsolarPoint } from '@/shared/lib'
import type { LatLon, Vec3 } from '@/shared/lib'
import type { Text } from '../text'
import type { TrafficConditions } from '../traffic/disruption'
import { isHourFrozen, withUtcHour } from '../world/time'
import type { WorldState } from '../world/types'
import { FLIGHT_SPACING_M, fleetSlots } from './formation'
import type { Offset } from './formation'
import {
  DISPLAY,
  KNOT_MS,
  SEA_RADIUS,
  airRadius,
  destination,
  groupDrill,
  machToMs,
  pathKm,
  trackPath,
} from './motion'
import type { Group } from './motion'
import type { AircraftType, Fleet, FlightBase } from './units'

/**
 * 훈련 장면: 대한민국 상공 공군 편대 비행과 태평양 대규모 연합 훈련. 사용자가 장면마다 켜고 끕니다.
 * 기종은 일반 유형(실루엣 계열)이고 상표·도장·로고는 넣지 않습니다. 훈련 공역·경로는 가상입니다.
 * 움직임은 상시 편대·함대와 같은 규칙(실제 단위 계산, DISPLAY 배율)을 따르고,
 * 화산재·강한 태양 폭풍·태풍·낮밤에 따라 비행을 멈추거나 훈련 해역을 옮깁니다(exerciseConditions).
 */

export type ExerciseId = 'korea' | 'pacific'

export const EXERCISE_IDS: readonly ExerciseId[] = ['korea', 'pacific']

export interface Exercise {
  id: ExerciseId
  name: Text
  /** 훈련 공역 가운데와 모든 경로를 덮는 반지름 (재해가 닿는지 볼 때) */
  center: LatLon
  radiusKm: number
}

export const EXERCISES: Record<ExerciseId, Exercise> = {
  korea: {
    id: 'korea',
    name: {
      ko: '대한민국 상공 공군 편대 비행',
      en: 'Air force formation flying over Korea',
    },
    center: { lat: 36.8, lon: 128.1 },
    radiusKm: 650,
  },
  pacific: {
    id: 'pacific',
    name: {
      ko: '태평양 연합 훈련',
      en: 'Combined Pacific exercise',
    },
    center: { lat: 18.8, lon: -161.2 },
    radiusKm: 1000,
  },
}

// ── 대형 ──

export type ExerciseFormation =
  | 'wedge'
  | 'diamond'
  | 'line-abreast'
  | 'echelon'
  | 'trail'
  | 'arrow'
  | 'break'
  | 'wall'
  | 'refuel-wait'
  | 'refuel-contact'

export const EXERCISE_FORMATIONS: readonly ExerciseFormation[] = [
  'wedge',
  'diamond',
  'line-abreast',
  'echelon',
  'trail',
  'arrow',
  'break',
  'wall',
  'refuel-wait',
  'refuel-contact',
]

const isExerciseFormation = (name: string): name is ExerciseFormation =>
  EXERCISE_FORMATIONS.some((f) => f === name)

const d = FLIGHT_SPACING_M

/** 쐐기(V자): 편대장 뒤로 왼쪽·오른쪽 번갈아 한 칸씩 */
function wedge(n: number): Offset[] {
  return Array.from({ length: n }, (_, k): Offset => {
    if (k === 0) return [0, 0]
    const rank = Math.ceil(k / 2)
    const side = k % 2 === 1 ? -1 : 1
    return [side * rank * d, -rank * 0.8 * d]
  })
}

/** 다이아몬드: 45° 돌린 격자를 앞에서부터 채움 (4기면 마름모, 9기면 3×3) */
function diamond(n: number): Offset[] {
  const size = Math.ceil(Math.sqrt(n))
  const cells: Offset[] = []
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) cells.push([(c - r) * d, -(c + r) * d + 0])
  // 앞줄부터, 같은 줄은 가운데 → 왼쪽 → 오른쪽
  cells.sort(
    (a, b) => b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0]) || a[0] - b[0],
  )
  return cells.slice(0, n)
}

/** 큰 화살: 쐐기 끝에 가운데 꼬리(슬롯) 한 기 */
function arrow(n: number): Offset[] {
  if (n < 4) return wedge(n)
  const head = wedge(n - 1)
  const deepest = Math.min(...head.map(([, y]) => y))
  return [...head, [0, deepest - 0.8 * d]]
}

/** 분산(브레이크): 가운데에서 사방으로 고르게 퍼짐 */
function burst(n: number): Offset[] {
  return Array.from({ length: n }, (_, k): Offset => {
    const a = (k / n) * 2 * Math.PI
    return [2.6 * d * Math.sin(a), -d + 2.6 * d * Math.cos(a)]
  })
}

/** 두 줄 횡대: 앞줄과 뒷줄 */
function wall(n: number): Offset[] {
  const perRow = Math.ceil(n / 2)
  return Array.from({ length: n }, (_, k): Offset => {
    const row = Math.floor(k / perRow)
    const col = k % perRow
    const inRow = row === 0 ? perRow : n - perRow
    return [(col - (inRow - 1) / 2) * 1.4 * d, -row * 1.5 * d]
  })
}

/** 공중급유: 급유기(1번) 뒤 양옆에서 기다리거나(wait), 1번 수유기가 붐 바로 뒤에 붙음(contact) */
function refuel(n: number, contact: boolean): Offset[] {
  return Array.from({ length: n }, (_, k): Offset => {
    if (k === 0) return [0, 0]
    if (contact && k === 1) return [0, -0.7 * d]
    const i = contact ? k - 1 : k
    const rank = Math.ceil(i / 2)
    const side = i % 2 === 1 ? -1 : 1
    return [side * (0.6 + 0.6 * rank) * d, -(0.4 + 0.5 * rank) * d]
  })
}

/** n기 대형 자리 (기준기에서 본 실제 거리, m: [오른쪽, 앞쪽]) */
export function exerciseSlots(
  formation: ExerciseFormation,
  n: number,
): Offset[] {
  switch (formation) {
    case 'wedge':
      return wedge(n)
    case 'diamond':
      return diamond(n)
    case 'line-abreast':
      return Array.from({ length: n }, (_, k): Offset => [
        (k - (n - 1) / 2) * 1.4 * d,
        0,
      ])
    case 'echelon':
      return Array.from({ length: n }, (_, k): Offset => [k * d, -k * d])
    case 'trail':
      return Array.from({ length: n }, (_, k): Offset => [0, -k * 1.2 * d])
    case 'arrow':
      return arrow(n)
    case 'break':
      return burst(n)
    case 'wall':
      return wall(n)
    case 'refuel-wait':
      return refuel(n, false)
    case 'refuel-contact':
      return refuel(n, true)
  }
}

// ── 편대·함대 ──

export interface ExerciseFlight extends FlightBase {
  exercise: ExerciseId
  drill: ExerciseFormation[]
  /** 꼬리에서 연막을 냄 (곡예 비행) */
  smoke?: boolean
  /** 낮에만 남 (밤이 되면 착륙) */
  daylightOnly?: boolean
  /** 작은 화면에서 그릴 수 (앞에서부터) */
  compact: number
}

export interface ExerciseFleet extends Fleet {
  exercise: ExerciseId
  /** 갑판에서 떠 정찰하는 헬기 수 */
  helicopters: number
  compactHelicopters: number
}

export const EXERCISE_FLIGHTS: ExerciseFlight[] = [
  {
    id: 'ex-aerobatic',
    exercise: 'korea',
    name: {
      ko: '곡예 비행 편대 (훈련기 8기)',
      en: 'Aerobatic team (8 trainers)',
    },
    area: { ko: '한반도 중부 상공', en: 'Over central Korea' },
    aircraft: Array.from({ length: 8 }, (): AircraftType => 'trainer'),
    mach: 0.6,
    altitudeKm: 3,
    track: {
      center: { lat: 36.6, lon: 127.8 },
      headingDeg: 0,
      straightKm: 320,
      turnKm: 110,
    },
    drill: ['wedge', 'diamond', 'line-abreast', 'arrow', 'break'],
    smoke: true,
    daylightOnly: true,
    compact: 6,
  },
  {
    id: 'ex-korea-fighters',
    exercise: 'korea',
    name: {
      ko: '공군 혼성 전투기 편대 (4개 기종 8기)',
      en: 'Mixed fighter formation (4 types, 8 aircraft)',
    },
    area: { ko: '동해안 상공', en: 'Over the east coast' },
    aircraft: [
      'gen5',
      'gen45',
      'gen45',
      'gen4-heavy',
      'gen4-heavy',
      'gen4-light',
      'gen4-light',
      'gen5',
    ],
    mach: 0.85,
    altitudeKm: 8,
    track: {
      center: { lat: 37.2, lon: 128.9 },
      headingDeg: 20,
      straightKm: 420,
      turnKm: 140,
    },
    drill: ['wedge', 'diamond', 'line-abreast', 'echelon'],
    compact: 4,
  },
  {
    id: 'ex-strike-package',
    exercise: 'pacific',
    name: {
      ko: '연합 전투기 전력 (8기)',
      en: 'Combined fighter package (8 aircraft)',
    },
    area: { ko: '하와이 서남쪽 훈련 공역', en: 'Southwest of Hawaii' },
    aircraft: [
      'gen4-heavy',
      'gen4-heavy',
      'gen4-heavy',
      'gen4-heavy',
      'gen45',
      'gen45',
      'gen45',
      'gen45',
    ],
    mach: 0.85,
    altitudeKm: 10,
    track: {
      center: { lat: 20.2, lon: -160.6 },
      headingDeg: 80,
      straightKm: 700,
      turnKm: 260,
    },
    drill: ['wall', 'wedge', 'line-abreast', 'trail'],
    compact: 4,
  },
  {
    id: 'ex-aew',
    exercise: 'pacific',
    name: {
      ko: '조기경보기와 호위 전투기',
      en: 'Early warning aircraft with escorts',
    },
    area: {
      ko: '훈련 공역 북서쪽 감시 궤도',
      en: 'Northwest surveillance orbit',
    },
    aircraft: ['aew', 'gen4-light', 'gen4-light'],
    mach: 0.6,
    altitudeKm: 9,
    track: {
      center: { lat: 22.4, lon: -164.2 },
      headingDeg: 40,
      straightKm: 360,
      turnKm: 130,
    },
    drill: ['wedge', 'trail'],
    compact: 3,
  },
  {
    id: 'ex-tanker',
    exercise: 'pacific',
    name: {
      ko: '공중급유기와 수유 전투기',
      en: 'Tanker with receiving fighters',
    },
    area: { ko: '훈련 공역 동쪽 급유 궤도', en: 'Eastern refueling track' },
    aircraft: ['tanker', 'gen45', 'gen45', 'gen45'],
    mach: 0.7,
    altitudeKm: 8.5,
    track: {
      center: { lat: 17.4, lon: -157.9 },
      headingDeg: 120,
      straightKm: 500,
      turnKm: 170,
    },
    drill: ['refuel-wait', 'refuel-contact'],
    compact: 3,
  },
  {
    id: 'ex-stealth',
    exercise: 'pacific',
    name: {
      ko: '스텔스기 편대 (폭격기 1기 + 전투기 4기)',
      en: 'Stealth formation (1 bomber + 4 fighters)',
    },
    area: { ko: '훈련 공역 남서쪽', en: 'Southwest of the exercise area' },
    aircraft: ['stealth-bomber', 'gen5', 'gen5', 'gen5', 'gen5'],
    mach: 0.8,
    altitudeKm: 11,
    track: {
      center: { lat: 15.6, lon: -163.8 },
      headingDeg: 60,
      straightKm: 600,
      turnKm: 220,
    },
    drill: ['wedge', 'line-abreast', 'trail'],
    compact: 3,
  },
]

export const EXERCISE_FLEETS: ExerciseFleet[] = [
  {
    id: 'ex-csg',
    exercise: 'pacific',
    name: {
      ko: '연합 항모 전단 (호위함 포함 7척)',
      en: 'Combined carrier group (7 ships with escorts)',
    },
    area: { ko: '하와이 서남쪽 훈련 해역', en: 'Southwest of Hawaii' },
    ships: [
      { ship: 'cruiser', role: 'inner' },
      { ship: 'destroyer', role: 'inner' },
      { ship: 'carrier', role: 'center' },
      { ship: 'destroyer', role: 'inner' },
      { ship: 'destroyer', role: 'inner' },
      { ship: 'frigate', role: 'outer' },
      { ship: 'frigate', role: 'outer' },
    ],
    knots: 26,
    track: {
      center: { lat: 18.0, lon: -162.0 },
      headingDeg: 90,
      straightKm: 500,
      turnKm: 200,
    },
    drill: ['circular', 'column', 'circular', 'line-abreast'],
    helicopters: 2,
    compactHelicopters: 1,
  },
]

/** 훈련 장면 편대의 움직임 (상시 편대와 같은 규칙, 자리 수는 편대마다) */
export function exerciseFlightGroup(
  flight: ExerciseFlight,
  count: number,
  index = 0,
): Group {
  const path = trackPath(flight.track)
  const cache = new Map<ExerciseFormation, Offset[]>()
  return {
    id: flight.id,
    path,
    lapKm: pathKm(path),
    speedMs: machToMs(flight.mach, flight.altitudeKm),
    radius: airRadius(flight.altitudeKm),
    timeScale: DISPLAY.timeScale.air,
    hold: DISPLAY.drill.air.hold,
    change: DISPLAY.drill.air.change,
    slotsOf: (name) => {
      const formation = isExerciseFormation(name) ? name : 'wedge'
      let slots = cache.get(formation)
      if (!slots) {
        slots = exerciseSlots(formation, count)
        cache.set(formation, slots)
      }
      return slots
    },
    sequence: flight.drill,
    start: (index * 0.29 + 0.13) % 1,
  }
}

export function exerciseFleetGroup(fleet: ExerciseFleet, index = 0): Group {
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
    slotsOf: (name) => {
      let slots = cache.get(name)
      if (!slots) {
        slots = fleetSlots(
          name === 'column' || name === 'line-abreast' ? name : 'circular',
          roles,
        )
        cache.set(name, slots)
      }
      return slots
    },
    sequence: fleet.drill,
    start: (index * 0.41 + 0.2) % 1,
  }
}

export const EXERCISE_FLIGHT_GROUPS = EXERCISE_FLIGHTS.map((f, k) =>
  exerciseFlightGroup(f, f.aircraft.length, k),
)
export const EXERCISE_FLEET_GROUPS = EXERCISE_FLEETS.map((f, k) =>
  exerciseFleetGroup(f, k),
)

export interface RosterFlight {
  flight: ExerciseFlight
  group: Group
  /** 그릴 기체 (작은 화면이면 앞에서부터 compact기) */
  aircraft: ExerciseFlight['aircraft']
}

export interface RosterFleet {
  fleet: ExerciseFleet
  group: Group
  helicopters: number
}

export interface Roster {
  flights: RosterFlight[]
  fleets: RosterFleet[]
}

/** 이보다 좁은 화면(px)은 기체 수를 줄여 그림 */
export const EXERCISE_COMPACT_WIDTH = 768

const rosters = new Map<boolean, Roster>()

/** 그릴 편대·함대 (작은 화면은 수를 줄임, 대형도 줄인 수로 다시 계산) */
export function exerciseRoster(compact: boolean): Roster {
  let roster = rosters.get(compact)
  if (!roster) {
    roster = {
      flights: EXERCISE_FLIGHTS.map((flight, k) => {
        const aircraft = compact
          ? flight.aircraft.slice(0, flight.compact)
          : flight.aircraft
        return {
          flight,
          aircraft,
          group: compact
            ? exerciseFlightGroup(flight, aircraft.length, k)
            : EXERCISE_FLIGHT_GROUPS[k],
        }
      }),
      fleets: EXERCISE_FLEETS.map((fleet, k) => ({
        fleet,
        group: EXERCISE_FLEET_GROUPS[k],
        helicopters: compact ? fleet.compactHelicopters : fleet.helicopters,
      })),
    }
    rosters.set(compact, roster)
  }
  return roster
}

// ── 재해·낮밤 ──

/** 비행을 멈춘 까닭 */
export type AirHold = 'ash' | 'solar'
/** 곡예 비행(낮에만)을 멈춘 까닭 */
export type DisplayHold = AirHold | 'night' | 'storm'
/** 헬기를 갑판에 묶어 둔 까닭 */
export type HeloHold = AirHold | 'storm'

export interface ExerciseCondition {
  air: AirHold | null
  display: DisplayHold | null
  helo: HeloHold | null
  /** 태풍을 피해 옮긴 훈련 공역 가운데 (옮기지 않았으면 null) */
  shift: LatLon | null
}

/** 태풍 반경 가장자리에서 이만큼(km) 더 떨어지도록 훈련 공역을 옮김 */
const STORM_MARGIN_KM = 150

/**
 * 시뮬레이션 시각의 태양 방향 (지구 셰이더와 같은 규칙: 빠르게 돌리면 시각을 고정).
 * 하루가 화면 1초로 지나가며 재생 중이면 낮밤이 깜빡이므로 null(낮밤 규칙을 쓰지 않음)
 */
export function sunDirection(
  state: Pick<WorldState, 'year' | 'speed' | 'heldHour' | 'running'>,
): Vec3 | null {
  if (state.running && state.speed === 'day') return null
  const year = isHourFrozen(state.speed)
    ? withUtcHour(state.year, state.heldHour)
    : state.year
  return latLonToVector3(subsolarPoint(year))
}

/** 태양 고도의 사인 (0보다 작으면 해가 진 것) */
export function sunElevation(at: LatLon, sun: Vec3): number {
  const v = latLonToVector3(at)
  return v[0] * sun[0] + v[1] * sun[1] + v[2] * sun[2]
}

/** from에서 to를 보는 방위각 (도, 북쪽에서 시계 방향) */
function bearingDeg(from: LatLon, to: LatLon): number {
  const r = Math.PI / 180
  const y = Math.sin((to.lon - from.lon) * r) * Math.cos(to.lat * r)
  const x =
    Math.cos(from.lat * r) * Math.sin(to.lat * r) -
    Math.sin(from.lat * r) *
      Math.cos(to.lat * r) *
      Math.cos((to.lon - from.lon) * r)
  return Math.atan2(y, x) / r
}

/**
 * 재해·낮밤 → 훈련 조건. 운항(traffic)과 같은 재해 구역을 씁니다.
 * - 화산재 구역이 훈련 공역에 닿으면 그 장면의 모든 비행을 멈춤(헬기 포함)
 * - 강한 태양 폭풍(G4 이상, 극항로를 돌리는 수준)이면 위성 항법·통신 장애로 모든 훈련 비행을 멈춤
 * - 태풍 반경이 훈련 공역에 닿으면 장면 전체(함대·편대)를 태풍 반대쪽으로 옮기고 헬기는 갑판에 둠,
 *   곡예 비행은 취소
 * - 곡예 비행(낮에만)은 훈련 공역에 해가 지면 멈춤 (sun이 null이면 낮밤을 보지 않음)
 */
export function exerciseConditions(
  c: TrafficConditions,
  sun: Vec3 | null,
): Record<ExerciseId, ExerciseCondition> {
  return {
    korea: exerciseCondition(EXERCISES.korea, c, sun),
    pacific: exerciseCondition(EXERCISES.pacific, c, sun),
  }
}

function exerciseCondition(
  ex: Exercise,
  c: TrafficConditions,
  sun: Vec3 | null,
): ExerciseCondition {
  const touches = (zone: { center: LatLon; radiusKm: number }) =>
    distanceKm(zone.center, ex.center) < zone.radiusKm + ex.radiusKm
  const air: AirHold | null = c.ash.some(touches)
    ? 'ash'
    : c.polarReroute
      ? 'solar'
      : null
  const storm = c.storms.find(touches)
  let shift: LatLon | null = null
  if (storm) {
    const away = bearingDeg(storm.center, ex.center)
    shift = destination(
      storm.center,
      away,
      storm.radiusKm + ex.radiusKm + STORM_MARGIN_KM,
    )
  }
  const night = sun !== null && sunElevation(ex.center, sun) < 0
  return {
    air,
    display: air ?? (storm ? 'storm' : night ? 'night' : null),
    helo: air ?? (storm ? 'storm' : null),
    shift,
  }
}

/** 그 편대가 지금 날 수 있는지 */
export function flightHold(
  flight: ExerciseFlight,
  condition: ExerciseCondition,
): DisplayHold | null {
  return flight.daylightOnly ? condition.display : condition.air
}

// ── 장면 옮기기 (태풍 우회) ──

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** from → to로 구를 돌리는 회전 (축·각). 같은 방향이면 각 0 */
export interface Rotation {
  axis: Vec3
  angle: number
}

export function rotationBetween(from: Vec3, to: Vec3, out: Rotation): Rotation {
  const [ax, ay, az] = from
  const [bx, by, bz] = to
  const x = ay * bz - az * by
  const y = az * bx - ax * bz
  const z = ax * by - ay * bx
  const s = Math.hypot(x, y, z)
  out.angle = Math.atan2(s, dot(from, to))
  if (s < 1e-12) {
    out.angle = 0
    out.axis[0] = 0
    out.axis[1] = 1
    out.axis[2] = 0
    return out
  }
  out.axis[0] = x / s
  out.axis[1] = y / s
  out.axis[2] = z / s
  return out
}

/** 로드리게스 회전 (v를 바꿈) */
export function rotate(v: Vec3, r: Rotation): Vec3 {
  if (r.angle === 0) return v
  const [kx, ky, kz] = r.axis
  const cos = Math.cos(r.angle)
  const sin = Math.sin(r.angle)
  const kv = kx * v[0] + ky * v[1] + kz * v[2]
  const cx = ky * v[2] - kz * v[1]
  const cy = kz * v[0] - kx * v[2]
  const cz = kx * v[1] - ky * v[0]
  v[0] = v[0] * cos + cx * sin + kx * kv * (1 - cos)
  v[1] = v[1] * cos + cy * sin + ky * kv * (1 - cos)
  v[2] = v[2] * cos + cz * sin + kz * kv * (1 - cos)
  return v
}

// ── 함재 헬기 ──

export type HeloPhase = 'deck' | 'lift' | 'patrol' | 'return' | 'land'

/** 단계별 시간 (화면 초) */
export const HELO_TIMES: Record<HeloPhase, number> = {
  deck: 8,
  lift: 3,
  patrol: 26,
  return: 4,
  land: 3,
}

/** 정찰 꽃잎 경로의 반지름 (진형 간격과 같은 배율로 키우기 전, m) */
export const HELO_PATROL_M = 9000

export interface HeloState {
  phase: HeloPhase
  /** 단계 안 경과 시간 (화면 초) */
  t: number
  /** 돌아오기 시작한 자리 ([오른쪽, 앞쪽] m) */
  from: Offset
}

/** k번째 헬기: 서로 반 주기 어긋나 뜸 */
export function newHelo(k: number): HeloState {
  return { phase: 'deck', t: k * 19, from: [0, 0] }
}

/** 정찰 경로: 함대 가운데를 지나는 네 꽃잎(장미 곡선 r = R·sin 2θ) */
export function patrolOffset(u: number, out: Offset = [0, 0]): Offset {
  const theta = 2 * Math.PI * Math.min(1, Math.max(0, u))
  const r = HELO_PATROL_M * Math.sin(2 * theta)
  out[0] = r * Math.cos(theta)
  out[1] = r * Math.sin(theta)
  return out
}

/**
 * dt초만큼 헬기를 움직임. hold면 새로 뜨지 않고, 떠 있으면 바로 돌아와 내림
 */
export function stepHelo(h: HeloState, dt: number, hold: boolean): HeloState {
  if (dt <= 0) return h
  if (hold && (h.phase === 'lift' || h.phase === 'patrol')) {
    h.from =
      h.phase === 'patrol' ? patrolOffset(h.t / HELO_TIMES.patrol) : [0, 0]
    h.phase = 'return'
    h.t = 0
  }
  if (hold && h.phase === 'deck') {
    h.t = Math.min(h.t, HELO_TIMES.deck * 0.5)
    return h
  }
  h.t += dt
  while (h.t >= HELO_TIMES[h.phase]) {
    h.t -= HELO_TIMES[h.phase]
    h.phase = NEXT[h.phase]
  }
  return h
}

const NEXT: Record<HeloPhase, HeloPhase> = {
  deck: 'lift',
  lift: 'patrol',
  // 꽃잎 경로는 함대 가운데에서 끝나므로 바로 내림
  patrol: 'land',
  // 재해로 정찰을 멈추고 돌아온 뒤 내림
  return: 'land',
  land: 'deck',
}

export interface HeloOffset {
  /** 갑판 자리에서 본 [오른쪽, 앞쪽] (m, 진형과 같은 배율) */
  offset: Offset
  /** 0이면 갑판, 1이면 비행 고도 */
  height: number
  /** 진행 방향 [오른쪽, 앞쪽] (단위, 0이면 함대 방향) */
  heading: Offset
  /** 회전날개가 도는지 */
  spinning: boolean
}

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

const pA: Offset = [0, 0]
const pB: Offset = [0, 0]

export function heloOffset(h: HeloState, out: HeloOffset): HeloOffset {
  const u = h.t / HELO_TIMES[h.phase]
  out.heading[0] = 0
  out.heading[1] = 1
  out.spinning = h.phase !== 'deck'
  switch (h.phase) {
    case 'deck':
      out.offset[0] = 0
      out.offset[1] = 0
      out.height = 0
      return out
    case 'lift':
      out.offset[0] = 0
      out.offset[1] = 0
      out.height = smooth(u)
      return out
    case 'land':
      out.offset[0] = 0
      out.offset[1] = 0
      out.height = 1 - smooth(u)
      return out
    case 'patrol': {
      patrolOffset(u, out.offset)
      patrolOffset(u - 0.002, pA)
      patrolOffset(u + 0.002, pB)
      const hx = pB[0] - pA[0]
      const hy = pB[1] - pA[1]
      const l = Math.hypot(hx, hy)
      if (l > 1e-6) {
        out.heading[0] = hx / l
        out.heading[1] = hy / l
      }
      out.height = 1
      return out
    }
    case 'return': {
      const e = smooth(u)
      out.offset[0] = h.from[0] * (1 - e)
      out.offset[1] = h.from[1] * (1 - e)
      const l = Math.hypot(h.from[0], h.from[1])
      if (l > 1e-6) {
        out.heading[0] = -h.from[0] / l
        out.heading[1] = -h.from[1] / l
      }
      out.height = 1
      return out
    }
  }
}

export const newHeloOffset = (): HeloOffset => ({
  offset: [0, 0],
  height: 0,
  heading: [0, 1],
  spinning: false,
})

/**
 * 3D 장면이 그릴 때마다 채우는 지금 상태 (정보 패널·화면 읽기 요약이 1초마다 읽음).
 * 매 프레임 바뀌므로 상태 저장소에 두지 않음
 */
export const exerciseLive: {
  helos: HeloPhase[]
  /** 태풍을 피해 장면을 옮긴 회전 (옮기지 않았으면 각 0) */
  shift: Record<ExerciseId, Rotation>
} = {
  helos: [],
  shift: {
    korea: { axis: [0, 1, 0], angle: 0 },
    pacific: { axis: [0, 1, 0], angle: 0 },
  },
}

// ── 요약 (정보 패널·화면 읽기용) ──

export interface ExerciseReport {
  id: ExerciseId
  name: Text
  on: boolean
  aircraft: number
  ships: number
  /** 헬기마다 지금 단계 (3D 장면이 아직 없으면 갑판 대기) */
  helos: HeloPhase[]
  air: AirHold | null
  display: DisplayHold | null
  helo: HeloHold | null
  shifted: boolean
  /** 편대·함대마다 지금 대형 (바꾸는 중이면 to가 다름) */
  formations: Array<{ name: Text; from: string; to: string }>
}

export function exerciseReports(
  on: Record<ExerciseId, boolean>,
  roster: Roster,
  conditions: Record<ExerciseId, ExerciseCondition>,
  screenSec: number,
  helos: readonly HeloPhase[],
): ExerciseReport[] {
  let h = 0
  const phasesOf = roster.fleets.map((r) =>
    Array.from(
      { length: r.helicopters },
      (): HeloPhase => helos[h++] ?? 'deck',
    ),
  )
  return EXERCISE_IDS.map((id) => {
    const flights = roster.flights.filter((r) => r.flight.exercise === id)
    const fleets = roster.fleets
      .map((r, k) => ({ ...r, phases: phasesOf[k] }))
      .filter((r) => r.fleet.exercise === id)
    const c = conditions[id]
    return {
      id,
      name: EXERCISES[id].name,
      on: on[id],
      aircraft: flights.reduce((n, r) => n + r.aircraft.length, 0),
      ships: fleets.reduce((n, r) => n + r.fleet.ships.length, 0),
      helos: fleets.flatMap((r) => r.phases),
      air: c.air,
      display: flights.some((r) => r.flight.daylightOnly) ? c.display : null,
      helo: fleets.some((r) => r.helicopters > 0) ? c.helo : null,
      shifted: c.shift !== null,
      formations: [...flights, ...fleets].map((r) => {
        const phase = groupDrill(r.group, screenSec)
        return {
          name: 'flight' in r ? r.flight.name : r.fleet.name,
          from: phase.from,
          to: phase.to,
        }
      }),
    }
  })
}
