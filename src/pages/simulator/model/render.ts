// "지구본을 얼마나 자주 그릴지"를 정하는 규칙입니다. 이 프로젝트의 핵심 성능 장치 가운데 하나입니다.
//
// 3D는 보통 매 화면 갱신(초당 60~120번)마다 그리지만, 아무것도 움직이지 않는데 계속 그리면 배터리와 발열만 늡니다.
// 그래서 Canvas를 "필요할 때만 그리기"(frameloop="demand")로 두고, 여기서 다음 프레임이 필요한지 정합니다.

import type { WorldState } from './world/types'

/**
 * 그리기 방식 세 가지
 * - full: 매 화면 갱신마다(재생 중, 사용자가 끄는 중, 카메라가 움직이는 중, 재해 효과가 변하는 중)
 * - ambient: 초당 약 30번(한 바퀴에 3분쯤 걸리는 자동 회전처럼 느린 움직임만 있을 때)
 * - idle: 쉼. 상태가 바뀌거나 조작이 있을 때만 다시 그림
 */
export type RenderMode = 'full' | 'ambient' | 'idle'

/** 그리기 방식을 정하는 데 필요한 지금 상황 */
export interface RenderInputs {
  /** 시뮬레이션 재생 중 */
  running: boolean
  /** 끌기·확대 중이거나 손을 뗀 뒤 감속 중 */
  interacting: boolean
  /** 버튼·키보드로 정한 지점까지 카메라가 움직이는 중 */
  cameraMoving: boolean
  /** 재해 효과가 실제 시간에 따라 바뀌는 중 (transientUntil 전) */
  transient: boolean
  autoRotate: boolean
  /** 운항·별·셰이더 애니메이션처럼 멈춤 중에도 움직이는 것 (동작 줄이기면 없음) */
  ambientMotion: boolean
}

/** 상황 → 그리기 방식. 위에서부터 "가장 자주 그려야 하는 조건"을 먼저 확인합니다 */
export function renderMode(inputs: RenderInputs): RenderMode {
  if (
    inputs.running ||
    inputs.interacting ||
    inputs.cameraMoving ||
    inputs.transient
  )
    return 'full'
  if (inputs.autoRotate || inputs.ambientMotion) return 'ambient'
  return 'idle'
}

/**
 * ambient에서 다음 프레임까지 기다리는 시간(ms). 초당 30번이면 33ms지만,
 * 타이머가 끝난 "뒤의 다음 화면 갱신"에 그려지므로 조금 짧게(25ms) 잡아야 실제로 30번이 됩니다
 */
export const AMBIENT_FRAME_MS = 25

/** 다음 프레임을 요청하기까지 기다릴 시간(ms). 0이면 바로, null이면 요청하지 않음(쉼) */
export function nextFrameDelay(mode: RenderMode): number | null {
  if (mode === 'full') return 0
  if (mode === 'ambient') return AMBIENT_FRAME_MS
  return null
}

/**
 * 재해가 시작된 뒤 화면·운항이 "실제 시간"에 따라 바뀌는 가장 긴 시간(60초).
 * 이 시간 동안은 재생을 멈춰 두어도 매 프레임 그려야 합니다. 근거:
 * - 화산재·충돌 잔해: 40초 짙다가 20초에 걸쳐 사라짐
 * - 소행성 피해 도시의 결항: 60초
 * - 쓰나미: 화면 1초 = 1시간이라 지구 반대편까지 약 28초, 결항은 마지막 도달 30초 뒤까지
 */
export const TRANSIENT_MS = 60_000

/**
 * 실제 시간에 따른 재해 효과가 모두 끝나는 시각(performance.now 기준).
 * 가장 최근에 시작한 재해의 시각 + 60초. 재해가 하나도 없으면 −Infinity(= 이미 끝남)
 */
export function transientUntil(
  state: Pick<
    WorldState,
    | 'eruptions'
    | 'tsunamis'
    | 'impacts'
    | 'quakes'
    | 'wildfires'
    | 'solarStorms'
  >,
): number {
  let latest = Number.NEGATIVE_INFINITY
  for (const list of [
    state.eruptions,
    state.tsunamis,
    state.impacts,
    state.quakes,
    state.wildfires,
    state.solarStorms,
  ])
    for (const item of list) latest = Math.max(latest, item.startedAt)
  return latest + TRANSIENT_MS
}
