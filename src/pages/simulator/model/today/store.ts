// 오늘의 지구의 상태 저장소(zustand)입니다: 켜졌는지, 자료를 받았는지, 어느 지진을 보고 있는지.
// 세계 상태(world/store.ts)와 따로 둔 까닭: 가상 시뮬레이션과 실제 기록은 서로 영향을 주지 않습니다.

import { create } from 'zustand'
import type { TodayData } from './today'

/** 자료 불러오기 상태: 아직 안 함 · 불러오는 중 · 준비됨 · 실패 */
export type TodayStatus = 'idle' | 'loading' | 'ready' | 'error'

/** 저장소의 모양(상태와 동작) */
interface TodayStore {
  /** 지구에 실제 지진·오로라를 표시 */
  enabled: boolean
  status: TodayStatus
  data: TodayData | null
  /** 사이트 자료를 받지 못해 코드에 넣어 둔 스냅숏을 보여 주는 중 */
  fromSnapshot: boolean
  /** 카메라를 보낼 지진 */
  focusId: string | null
  /** 같은 지진을 다시 골라도 카메라가 가도록 고를 때마다 늘림 */
  focusTick: number
  setEnabled: (enabled: boolean) => void
  /** 지진을 고르면 표시를 켜고 카메라를 그쪽으로 */
  focus: (quakeId: string) => void
  /**
   * 아직 받지 않았거나 실패했으면 불러옴 (불러오는 중이면 기다리지 않고 돌아감).
   * 받지 못하면 fallback(스냅숏)으로 대신 보여 주고, 다음에 다시 부르면 사이트 자료를 다시 시도함
   */
  ensureLoaded: (
    loader: () => Promise<TodayData | null>,
    fallback?: () => Promise<TodayData | null>,
  ) => Promise<void>
}

/**
 * 저장소. loader와 fallback을 인자로 받는 까닭: 이 모델이 "어디서 어떻게 받는지"(api 폴더)를 몰라도 되게 하고,
 * 테스트에서는 가짜 함수를 넣을 수 있게 하려는 것입니다(의존성 주입)
 */
export const useToday = create<TodayStore>()((set, get) => ({
  enabled: false,
  status: 'idle',
  data: null,
  fromSnapshot: false,
  focusId: null,
  focusTick: 0,
  setEnabled: (enabled) => set({ enabled }),
  // 지진을 고르면 표시도 함께 켜고, focusTick을 1 올립니다.
  // 같은 지진을 다시 골라도 값이 바뀌므로 카메라를 다시 보내는 이펙트가 실행됩니다
  focus: (quakeId) =>
    set((s) => ({
      enabled: true,
      focusId: quakeId,
      focusTick: s.focusTick + 1,
    })),
  ensureLoaded: async (loader, fallback) => {
    const { status, fromSnapshot } = get()
    // 이미 사이트 자료로 준비됐거나 불러오는 중이면 아무것도 하지 않음. 스냅숏으로 보여 주는 중이면 사이트 자료를 다시 시도합니다
    if ((status === 'ready' && !fromSnapshot) || status === 'loading') return
    set({ status: 'loading' })
    // loader가 null을 돌려주면(받지 못했거나 모양이 다름) 대체 자료(내장 스냅숏)로 넘어감
    const data = await loader()
    if (data) {
      set({ status: 'ready', data, fromSnapshot: false })
      return
    }
    const snapshot = fallback ? await fallback() : null
    if (snapshot) set({ status: 'ready', data: snapshot, fromSnapshot: true })
    else set({ status: 'error' })
  },
}))
