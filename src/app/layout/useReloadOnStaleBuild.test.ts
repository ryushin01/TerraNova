// useReloadOnStaleBuild.ts의 테스트입니다. 검사하는 주제: useReloadOnStaleBuild.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 가짜 타이머(vi.useFakeTimers): setTimeout·setInterval의 시간을 테스트가 직접 넘깁니다(vi.advanceTimersByTime). 5초를 실제로 기다리지 않고도 "5초 뒤"를 검사할 수 있습니다. 끝나면 진짜 타이머로 되돌립니다.
// 훅 검사(renderHook): 훅은 컴포넌트 안에서만 부를 수 있으므로, 훅만 부르는 작은 컴포넌트를 대신 만들어 결과를 돌려주는 도우미를 씁니다.
// 가짜 함수(vi.fn): 콜백 자리에 넣어 불린 횟수와 인자를 확인합니다.
// 브라우저 저장소: jsdom이 제공하는 localStorage를 쓰고, 테스트끼리 영향을 주지 않게 시작할 때 비웁니다.

import { renderHook } from '@testing-library/react'
import { RELOAD_GUARD_MS, useReloadOnStaleBuild } from './useReloadOnStaleBuild'

const fail = () => window.dispatchEvent(new Event('vite:preloadError'))

describe('useReloadOnStaleBuild', () => {
  beforeEach(() => window.sessionStorage.clear())

  it('코드 조각을 받지 못하면 한 번만 다시 불러온다', () => {
    vi.useFakeTimers()
    try {
      const reload = vi.fn()
      const { unmount } = renderHook(() => useReloadOnStaleBuild(reload))
      fail()
      expect(reload).toHaveBeenCalledOnce()
      // 다시 불러온 뒤에도 실패하면 반복하지 않음
      fail()
      expect(reload).toHaveBeenCalledOnce()
      vi.advanceTimersByTime(RELOAD_GUARD_MS + 1)
      fail()
      expect(reload).toHaveBeenCalledTimes(2)
      unmount()
      fail()
      expect(reload).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })
})
