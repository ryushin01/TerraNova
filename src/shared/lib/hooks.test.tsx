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
