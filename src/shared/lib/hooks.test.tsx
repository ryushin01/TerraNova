// 테스트 파일입니다. 검사하는 주제: useMediaQuery / useDocumentTitle / useInterval / runWhenIdleAfterLoad / useHydrated.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 가짜 타이머(vi.useFakeTimers): setTimeout·setInterval의 시간을 테스트가 직접 넘깁니다(vi.advanceTimersByTime). 5초를 실제로 기다리지 않고도 "5초 뒤"를 검사할 수 있습니다. 끝나면 진짜 타이머로 되돌립니다.
// 훅 검사(renderHook): 훅은 컴포넌트 안에서만 부를 수 있으므로, 훅만 부르는 작은 컴포넌트를 대신 만들어 결과를 돌려주는 도우미를 씁니다.
// 전역 가짜(vi.stubGlobal): fetch·navigator 같은 브라우저 전역을 테스트용 가짜로 바꿉니다. 끝나면 vi.unstubAllGlobals로 되돌립니다.
// 감시(vi.spyOn): 있는 함수를 그대로 두거나 가짜로 바꾸면서 "불렸는지, 무엇으로 불렸는지"를 기록합니다.
// 가짜 함수(vi.fn): 콜백 자리에 넣어 불린 횟수와 인자를 확인합니다.
// act: 상태를 바꾸는 코드를 감싸면 React가 그에 따른 다시 그리기와 이펙트를 모두 끝낸 뒤에 다음 줄로 넘어갑니다.

import { act, render, renderHook, screen } from '@testing-library/react'
import { runWhenIdleAfterLoad } from './idle'
import {
  useDocumentTitle,
  useHydrated,
  useInterval,
  useMediaQuery,
  usePrefersReducedMotion,
} from './hooks'

/** matchMedia를 흉내 냄: matches 값을 바꾸고 change 이벤트로 알릴 수 있음 */
function mockMatchMedia(initial: boolean) {
  const listeners = new Set<() => void>()
  let matches = initial
  const original = window.matchMedia
  window.matchMedia = (query: string) =>
    ({
      get matches() {
        return matches
      },
      media: query,
      addEventListener: (_: string, listener: () => void) =>
        listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) =>
        listeners.delete(listener),
    }) as unknown as MediaQueryList
  return {
    set(next: boolean) {
      matches = next
      listeners.forEach((listener) => listener())
    },
    count: () => listeners.size,
    restore() {
      window.matchMedia = original
    },
  }
}

describe('useMediaQuery', () => {
  it('조건이 바뀌면 값이 따라 바뀌고, 사라지면 구독을 푼다', () => {
    const media = mockMatchMedia(false)
    try {
      function Probe() {
        return <p>{useMediaQuery('(max-width: 600px)') ? '좁음' : '넓음'}</p>
      }
      const { unmount } = render(<Probe />)
      expect(screen.getByText('넓음')).toBeInTheDocument()
      act(() => media.set(true))
      expect(screen.getByText('좁음')).toBeInTheDocument()
      unmount()
      expect(media.count()).toBe(0)
    } finally {
      media.restore()
    }
  })

  it('동작 줄이기 설정을 읽는다', () => {
    const media = mockMatchMedia(true)
    try {
      const { result } = renderHook(() => usePrefersReducedMotion())
      expect(result.current).toBe(true)
    } finally {
      media.restore()
    }
  })
})

describe('useDocumentTitle', () => {
  it('제목이 바뀌면 탭 제목도 바뀐다', () => {
    const { rerender } = renderHook(({ title }) => useDocumentTitle(title), {
      initialProps: { title: '처음' },
    })
    expect(document.title).toBe('처음')
    rerender({ title: '다음' })
    expect(document.title).toBe('다음')
  })
})

describe('useInterval', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('간격마다 가장 최근 함수를 부르고, 다시 그려도 타이머를 새로 걸지 않는다', () => {
    const first = vi.fn()
    const second = vi.fn()
    const { rerender, unmount } = renderHook(
      ({ callback }) => useInterval(callback, 1000),
      { initialProps: { callback: first } },
    )
    vi.advanceTimersByTime(600)
    // 다시 그린 뒤 400ms만 더 지나도 불림 = 타이머가 처음 건 그대로
    rerender({ callback: second })
    vi.advanceTimersByTime(400)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledOnce()
    unmount()
    vi.advanceTimersByTime(5000)
    expect(second).toHaveBeenCalledOnce()
  })
})

describe('runWhenIdleAfterLoad', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const loading = (state: DocumentReadyState) =>
    vi.spyOn(document, 'readyState', 'get').mockReturnValue(state)

  it('다 받은 페이지면 기다린 뒤 실행한다 (한가할 때 알림이 없는 브라우저)', () => {
    const run = vi.fn()
    runWhenIdleAfterLoad(run, { delayMs: 1000, timeoutMs: 2000 })
    vi.advanceTimersByTime(999)
    expect(run).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(run).toHaveBeenCalledOnce()
  })

  it('받는 중이면 load를 기다리고, 취소하면 실행하지 않는다', () => {
    const spy = loading('loading')
    try {
      const run = vi.fn()
      const cancel = runWhenIdleAfterLoad(run, { delayMs: 10, timeoutMs: 20 })
      vi.advanceTimersByTime(100)
      expect(run).not.toHaveBeenCalled()
      window.dispatchEvent(new Event('load'))
      vi.advanceTimersByTime(10)
      expect(run).toHaveBeenCalledOnce()

      const late = vi.fn()
      const cancelLate = runWhenIdleAfterLoad(late, {
        delayMs: 10,
        timeoutMs: 20,
      })
      cancelLate()
      window.dispatchEvent(new Event('load'))
      vi.advanceTimersByTime(100)
      expect(late).not.toHaveBeenCalled()
      cancel()
    } finally {
      spy.mockRestore()
    }
  })

  it('한가할 때 알림이 있으면 그때 실행하고, 취소하면 그 예약도 지운다', () => {
    const idle = vi.fn((_: () => void, __?: { timeout: number }) => 7)
    const cancelIdle = vi.fn()
    vi.stubGlobal('requestIdleCallback', idle)
    vi.stubGlobal('cancelIdleCallback', cancelIdle)
    const run = vi.fn()
    const cancel = runWhenIdleAfterLoad(run, { delayMs: 10, timeoutMs: 20 })
    vi.advanceTimersByTime(10)
    expect(idle).toHaveBeenCalledWith(run, { timeout: 20 })
    cancel()
    expect(cancelIdle).toHaveBeenCalledWith(7)
  })
})

describe('useHydrated', () => {
  it('브라우저에서 새로 그릴 때는 바로 true', () => {
    const { result } = renderHook(() => useHydrated())
    expect(result.current).toBe(true)
  })
})
