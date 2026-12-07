// 지구에서 고를 수 있는 위성·전투기 편대·함대를 한 목록(MILITARY_UNITS)으로 모으는 파일입니다.
// 패널의 선택 상자와 "지금 있는 곳으로 카메라 보내기"가 이 목록을 씁니다.
// 모형과 이름은 일반적인 유형만 씁니다(실제 기종의 상표·도장·부대 이름 없음). 위치는 설명용 가상 배치입니다.

import type { Vec3 } from '@/shared/lib'
import type { Text } from '../text'
import {
  DISPLAY,
  fleetGroup,
  flightGroup,
  groupCenter,
  satellitePose,
} from './motion'
import type { Group } from './motion'
import { newPose } from '../traffic/motion'
import { SATELLITES } from './satellites'
import type { Satellite } from './satellites'
import type { MilitaryLayer } from './store'
import { FLEETS, FLIGHTS } from './units'
import type { Fleet, FlightBase } from './units'
import {
  EXERCISE_FLEETS,
  EXERCISE_FLEET_GROUPS,
  EXERCISE_FLIGHTS,
  EXERCISE_FLIGHT_GROUPS,
  exerciseLive,
  rotate,
} from './exercise'
import type { ExerciseId } from './exercise'

/**
 * 고를 수 있는 개체 하나: 위성, 편대, 함대 가운데 하나(구별된 유니온. kind를 확인하면 나머지 필드가 정해짐).
 * 위성의 `exercise?: undefined`는 "위성에는 훈련 장면이 없다"를 타입으로 적어, unit.exercise를 종류 확인 없이 읽을 수 있게 합니다
 */
export type MilitaryUnit =
  | {
      kind: 'satellite'
      id: string
      layer: MilitaryLayer
      name: Text
      satellite: Satellite
      exercise?: undefined
    }
  | {
      kind: 'flight'
      id: string
      layer: MilitaryLayer
      name: Text
      flight: FlightBase
      group: Group
      /** 훈련 장면 편대이면 그 장면 */
      exercise?: ExerciseId
    }
  | {
      kind: 'fleet'
      id: string
      layer: MilitaryLayer
      name: Text
      fleet: Fleet
      group: Group
      exercise?: ExerciseId
    }

// 상시 편대·함대의 움직임 묶음(Group)을 미리 만들어 둠. map의 두 번째 인자 k는 순번입니다
export const FLIGHT_GROUPS = FLIGHTS.map((f, k) => flightGroup(f, k))
export const FLEET_GROUPS = FLEETS.map((f, k) => fleetGroup(f, k))

/**
 * 고를 수 있는 모든 개체: 위성 → 상시 편대 → 상시 함대 → 훈련 장면 편대 → 훈련 장면 함대.
 * (satellite): MilitaryUnit => ({ … })처럼 반환 타입을 적어 두면, 객체 모양이 유니온의 어느 갈래와도 안 맞을 때 바로 오류가 납니다
 */
export const MILITARY_UNITS: MilitaryUnit[] = [
  ...SATELLITES.map((satellite): MilitaryUnit => ({
    kind: 'satellite',
    id: satellite.id,
    layer: satellite.use === 'military' ? 'militarySat' : 'civilSat',
    name: satellite.name,
    satellite,
  })),
  ...FLIGHTS.map((flight, k): MilitaryUnit => ({
    kind: 'flight',
    id: flight.id,
    layer: 'flights',
    name: flight.name,
    flight,
    group: FLIGHT_GROUPS[k],
  })),
  ...FLEETS.map((fleet, k): MilitaryUnit => ({
    kind: 'fleet',
    id: fleet.id,
    layer: 'fleets',
    name: fleet.name,
    fleet,
    group: FLEET_GROUPS[k],
  })),
  ...EXERCISE_FLIGHTS.map((flight, k): MilitaryUnit => ({
    kind: 'flight',
    id: flight.id,
    layer: 'flights',
    name: flight.name,
    flight,
    group: EXERCISE_FLIGHT_GROUPS[k],
    exercise: flight.exercise,
  })),
  ...EXERCISE_FLEETS.map((fleet, k): MilitaryUnit => ({
    kind: 'fleet',
    id: fleet.id,
    layer: 'fleets',
    name: fleet.name,
    fleet,
    group: EXERCISE_FLEET_GROUPS[k],
    exercise: fleet.exercise,
  })),
]

/** id로 개체를 찾습니다(id가 없으면 undefined) */
export const findUnit = (id: string | null) =>
  id ? MILITARY_UNITS.find((u) => u.id === id) : undefined

/**
 * 위성의 실제 시각(초) = 화면 시각 × 시간 압축 배율.
 * 저궤도 위성도 한 바퀴에 90분이 걸려 그대로는 멈춘 듯 보이므로, 화면에서는 시간을 빨리 감습니다(배율은 motion.ts의 DISPLAY 한 곳에만)
 */
export const satelliteTime = (screenSec: number) =>
  screenSec * DISPLAY.timeScale.satellite

// unitDirection이 계산에 쓰는 임시 자세(매번 새로 만들지 않음)
const pose = newPose()

/** 그 개체가 "지금" 있는 방향(지구 중심에서 본 단위 벡터). 개체를 고르면 카메라를 그쪽으로 돌립니다 */
export function unitDirection(unit: MilitaryUnit, screenSec: number): Vec3 {
  if (unit.kind === 'satellite') {
    satellitePose(unit.satellite, satelliteTime(screenSec), pose)
    // [...pose.up]: 임시 자세의 배열을 그대로 돌려주면 다음 계산 때 값이 바뀌므로 복사해서 돌려줌
    return [...pose.up]
  }
  const center = groupCenter(unit.group, screenSec)
  // 훈련 장면이 태풍을 피해 옮겨졌으면 옮긴 자리로
  return unit.exercise
    ? rotate(center, exerciseLive.shift[unit.exercise])
    : center
}
