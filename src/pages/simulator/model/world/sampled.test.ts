// sampled.ts의 테스트입니다. 검사하는 주제: useWorldSampled.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 가짜 타이머(vi.useFakeTimers): setTimeout·setInterval의 시간을 테스트가 직접 넘깁니다(vi.advanceTimersByTime). 5초를 실제로 기다리지 않고도 "5초 뒤"를 검사할 수 있습니다. 끝나면 진짜 타이머로 되돌립니다.
// 훅 검사(renderHook): 훅은 컴포넌트 안에서만 부를 수 있으므로, 훅만 부르는 작은 컴포넌트를 대신 만들어 결과를 돌려주는 도우미를 씁니다.
// act: 상태를 바꾸는 코드를 감싸면 React가 그에 따른 다시 그리기와 이펙트를 모두 끝낸 뒤에 다음 줄로 넘어갑니다.
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.
// toBeCloseTo: 소수 계산은 오차가 있어(0.1 + 0.2 ≠ 0.3) 정확히 같은지가 아니라 "충분히 가까운지"를 봅니다.

import { act, renderHook } from '@testing-library/react'
import { SAMPLE_MS, useWorldSampled } from './sampled'
import { useWorld } from './store'

describe('useWorldSampled', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useWorld.getState().reset()
    vi.runOnlyPendingTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('사용자 조작으로 바뀐 값은 바로 보인다', () => {
    const { result } = renderHook(() => useWorldSampled((s) => s.seaLevel))
    act(() => useWorld.getState().setSeaLevel(7))
    expect(result.current).toBe(7)
  })

  it('재생 중 시간 진행은 일정 간격으로만 화면에 옮긴다', () => {
    let renders = 0
    const { result } = renderHook(() => {
      renders++
      return useWorldSampled((s) => s.year)
    })
    act(() => {
      useWorld.getState().setSpeed('year')
      useWorld.getState().setRunning(true)
    })
    const start = result.current
    const before = renders
    // 한 간격 안에 프레임 여러 개
    act(() => {
      for (let i = 0; i < 5; i++) useWorld.getState().tick(1 / 60)
    })
    expect(result.current).toBe(start)
    act(() => vi.advanceTimersByTime(SAMPLE_MS))
    expect(result.current).toBeCloseTo(useWorld.getState().year)
    expect(renders - before).toBe(1)
  })
})
