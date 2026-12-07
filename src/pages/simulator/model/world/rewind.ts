// 시간 되감기: 재생하는 동안 1년마다 세계 상태를 "되돌릴 시점"으로 남기고, 고른 시점으로 돌아갈 때 쓸 값을 찾습니다.
// 상태는 바꾸지 않고(불변) 새 배열을 돌려주는 순수 함수라, 저장소(store.ts)는 결과를 set으로 넣기만 합니다.
// 배열·객체는 복사하지 않고 그때의 참조를 그대로 담습니다: 저장소는 늘 새 배열을 만들어 바꾸므로(불변 갱신) 옛 참조가 나중에 바뀌지 않습니다.

import type { Checkpoint, HistoryPoint, WorldState } from './types'

/** 시점을 남기는 간격(년). 추이 그래프 표의 눈금(약 1년)과 비슷하게 */
export const CHECKPOINT_INTERVAL = 1
/** 남겨 두는 시점의 최대 수. 넘으면 하나 걸러 하나씩 솎습니다(맨 처음 시점은 남김) */
const MAX_CHECKPOINTS = 120

/**
 * 세계 상태에서 시점 하나를 만듭니다. 저장소의 상태 객체에는 동작 함수도 섞여 있어서,
 * 펼치기(...)로 통째로 복사하지 않고 필요한 값만 하나씩 고릅니다
 */
export function toCheckpoint(state: WorldState): Checkpoint {
  return {
    year: state.year,
    heldHour: state.heldHour,
    scenario: state.scenario,
    seaLevel: state.seaLevel,
    budget: state.budget,
    structures: state.structures,
    eruptions: state.eruptions,
    tsunamis: state.tsunamis,
    impacts: state.impacts,
    quakes: state.quakes,
    solarStorms: state.solarStorms,
    wildfires: state.wildfires,
    droughts: state.droughts,
    storms: state.storms,
    stormDamage: state.stormDamage,
    gridDamagedCityIds: state.gridDamagedCityIds,
    satellitesLost: state.satellitesLost,
    spent: state.spent,
    floodedCityIds: state.floodedCityIds,
  }
}

/**
 * 마지막 시점에서 1년 넘게 지났으면 지금 상태를 시점으로 더합니다(아니면 같은 배열을 그대로 돌려줌 → 다시 그리지 않음).
 * 시간 진행 직전에 부르므로, 처음 재생할 때의 상태가 첫 시점이 됩니다
 */
export function recordCheckpoint(
  checkpoints: Checkpoint[],
  state: WorldState,
): Checkpoint[] {
  const last = checkpoints.at(-1)
  // 마지막 시점에서 1년이 안 지났으면 그대로(같은 참조라 저장소가 바뀐 것으로 보지 않음)
  if (last && state.year - last.year < CHECKPOINT_INTERVAL) return checkpoints
  const next = [...checkpoints, toCheckpoint(state)]
  if (next.length <= MAX_CHECKPOINTS) return next
  // 한도를 넘으면 짝수 번째만 남겨 절반으로 줄임: 0번(맨 처음 시점)은 늘 남고, 간격은 고르게 2배가 됨
  return next.filter((_, i) => i % 2 === 0)
}

/** 그 연도에 남긴 시점을 찾습니다. 화면은 남긴 시점의 연도만 고르게 하므로 같은 연도가 있어야 하지만, 계산 오차를 감안해 아주 가까우면 같은 것으로 봅니다 */
export function findCheckpoint(
  checkpoints: Checkpoint[],
  year: number,
): Checkpoint | undefined {
  // 연도는 소수(예: 2031.4166…)라 === 대신 아주 작은 차이까지 같은 것으로 봄
  return checkpoints.find((c) => Math.abs(c.year - year) < 1e-6)
}

/** 되돌린 시점 뒤의 추이 기록을 잘라 냅니다(그 뒤는 아직 일어나지 않은 일이 됨) */
export function historyUntil(
  history: HistoryPoint[],
  year: number,
): HistoryPoint[] {
  // 되돌린 연도의 점까지는 남김(같은 연도를 소수 오차로 놓치지 않게 1e-6 여유)
  return history.filter((p) => p.year <= year + 1e-6)
}
