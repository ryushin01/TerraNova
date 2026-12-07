// 위성·군사 표시의 상태 저장소(zustand)입니다: 켜졌는지, 어떤 종류를 보일지, 어느 훈련 장면을 켤지, 무엇을 골랐는지.

import { create } from 'zustand'
import type { ExerciseId } from './exercise'

/** 지구에 보일 종류: 군사 위성 · 민간 위성 · 전투기 편대 · 함대 */
export type MilitaryLayer = 'militarySat' | 'civilSat' | 'flights' | 'fleets'

/** 종류 목록(패널에서 체크 상자를 차례로 그릴 때) */
export const MILITARY_LAYERS: readonly MilitaryLayer[] = [
  'militarySat',
  'civilSat',
  'flights',
  'fleets',
]

/** 저장소의 모양 */
interface MilitaryStore {
  /** 전체 켜기 (저사양 기기에서는 끔) */
  enabled: boolean
  layers: Record<MilitaryLayer, boolean>
  /** 훈련 장면 켜기 */
  exercises: Record<ExerciseId, boolean>
  /** 고른 위성·편대·함대 id */
  selectedId: string | null
  /** 같은 것을 다시 골라도 카메라가 가도록 고를 때마다 늘림 */
  focusTick: number
  setEnabled: (enabled: boolean) => void
  setLayer: (layer: MilitaryLayer, on: boolean) => void
  setExercise: (id: ExerciseId, on: boolean) => void
  select: (id: string | null) => void
}

/** 저장소 */
export const useMilitary = create<MilitaryStore>()((set) => ({
  enabled: true,
  layers: { militarySat: true, civilSat: true, flights: true, fleets: true },
  exercises: { korea: true, pacific: true },
  selectedId: null,
  focusTick: 0,
  setEnabled: (enabled) => set({ enabled }),
  // { ...s.layers, [layer]: on }: 지금 값을 복사하고 layer라는 이름의 칸만 바꿈. 대괄호는 "변수의 값을 키 이름으로"(계산된 속성 이름)
  setLayer: (layer, on) =>
    set((s) => ({ layers: { ...s.layers, [layer]: on } })),
  setExercise: (id, on) =>
    set((s) => ({ exercises: { ...s.exercises, [id]: on } })),
  // 고를 때마다 focusTick을 올려, 같은 것을 다시 골라도 카메라를 다시 보내게 합니다
  select: (id) => set((s) => ({ selectedId: id, focusTick: s.focusTick + 1 })),
}))

/**
 * 군사·위성의 화면 시계(화면 초).
 * 3D 장면이 그릴 때마다 늘리고(동작 줄이기면 멈춤), 정보 패널은 1초마다 읽습니다.
 * zustand 상태가 아니라 그냥 객체인 까닭: 매 프레임 바뀌는 값을 상태에 넣으면 구독하는 컴포넌트가 초당 60번 다시 그려집니다
 */
export const militaryClock = { t: 0 }
