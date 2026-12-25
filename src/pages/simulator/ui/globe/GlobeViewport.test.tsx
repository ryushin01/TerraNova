// GlobeViewport.tsx의 테스트입니다. 검사하는 주제: GlobeViewport.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 가짜 타이머(vi.useFakeTimers): setTimeout·setInterval의 시간을 테스트가 직접 넘깁니다(vi.advanceTimersByTime). 5초를 실제로 기다리지 않고도 "5초 뒤"를 검사할 수 있습니다. 끝나면 진짜 타이머로 되돌립니다.
// 사용자 입력 흉내(@testing-library/user-event): 클릭·타이핑·Tab 키를 실제 사용자처럼 차례로 일으킵니다. 이벤트 하나만 쏘는 fireEvent보다 실제 동작에 가깝습니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).
// 모듈 가짜(vi.mock): 무거운 의존 모듈(3D 묶음 등)을 가짜로 바꿔, 검사하려는 부분만 따로 떼어 봅니다.
// 전역 가짜(vi.stubGlobal): fetch·navigator 같은 브라우저 전역을 테스트용 가짜로 바꿉니다. 끝나면 vi.unstubAllGlobals로 되돌립니다.
// 감시(vi.spyOn): 있는 함수를 그대로 두거나 가짜로 바꾸면서 "불렸는지, 무엇으로 불렸는지"를 기록합니다.
// 가짜 함수(vi.fn): 콜백 자리에 넣어 불린 횟수와 인자를 확인합니다.
// act: 상태를 바꾸는 코드를 감싸면 React가 그에 따른 다시 그리기와 이펙트를 모두 끝낸 뒤에 다음 줄로 넘어갑니다.
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocale } from '@/shared/i18n'
import { useWorld } from '../../model/world/store'
import { useToday } from '../../model/today/store'
import type { TodayData } from '../../model/today/today'
import type { GlobeCanvasProps } from './GlobeCanvas'
import { GlobeViewport, IDLE_LOAD_MS, PREFETCH_DELAY_MS } from './GlobeViewport'

// WebGL이 없는 jsdom에서는 3D 묶음을 대역으로 바꾸고, 받은 설정과 카메라 조작을 기록함
const seen = vi.hoisted(() => ({
  canvas: null as null | GlobeCanvasProps,
  api: { rotate: vi.fn(), zoom: vi.fn(), focus: vi.fn() },
  fail: false,
  preloadGlobe: vi.fn(),
}))

vi.mock('./GlobeCanvas', () => ({
  GlobeCanvas: (props: GlobeCanvasProps) => {
    if (seen.fail) throw new Error('WebGL을 만들 수 없음')
    seen.canvas = props
    props.apiRef.current = seen.api
    return <div data-testid="canvas" />
  },
  preloadGlobe: seen.preloadGlobe,
}))

/** requestIdleCallback을 흉내 내고, 등록된 콜백을 직접 부를 수 있게 함 */
function stubIdleCallback() {
  const callbacks: Array<() => void> = []
  vi.stubGlobal(
    'requestIdleCallback',
    vi.fn((callback: () => void) => callbacks.push(callback)),
  )
  vi.stubGlobal('cancelIdleCallback', vi.fn())
  return callbacks
}

const STEP = Math.PI / 12

function setup(names = { globe: '지구본 조작 영역', autoRotate: '자동 회전' }) {
  render(
    <>
      <GlobeViewport hintId="hint" />
      <p id="hint">조작 안내</p>
    </>,
  )
  return {
    globe: screen.getByRole('group', { name: names.globe }),
    autoRotate: () => screen.getByRole('button', { name: names.autoRotate }),
    poster: () => document.querySelector('img'),
    status: () => screen.getByRole('status'),
  }
}

/** 첫 상호작용으로 3D를 불러오고, 지구가 보이게 함 */
async function wakeAndShow() {
  fireEvent.pointerMove(window)
  await screen.findByTestId('canvas')
  act(() => seen.canvas?.onReady?.())
}

function prefersReducedMotion(matches: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: matches && query.includes('reduced-motion'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
}

describe('GlobeViewport', () => {
  beforeEach(() => {
    seen.canvas = null
    seen.fail = false
    seen.api.rotate.mockClear()
    seen.api.zoom.mockClear()
    seen.preloadGlobe.mockClear()
  })
  afterEach(() => {
    // 흉내 낸 전역(requestIdleCallback 등)을 풀기 전에 화면을 정리
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
    Reflect.deleteProperty(window, '__terraNovaWoke')
    useLocale.setState({ locale: 'ko' })
    useWorld.getState().reset()
    window.history.replaceState(null, '', '/')
  })

  it('지구본 영역은 키보드 초점을 받고 조작 안내와 연결된다', () => {
    const { globe } = setup()
    expect(globe).toHaveAttribute('tabindex', '0')
    expect(globe).toHaveAttribute('aria-roledescription', '3D 지구본')
    expect(globe).toHaveAccessibleDescription('조작 안내')
  })

  it('처음에는 3D 없이 같은 시점의 정지 이미지를 먼저 보여 준다', () => {
    const { poster, status } = setup()
    expect(screen.queryByTestId('canvas')).toBeNull()
    // 같은 지구를 보여 주는 꾸밈 이미지라 대체 텍스트는 비움
    expect(poster()).toHaveAttribute('alt', '')
    expect(poster()?.getAttribute('srcset')).toMatch(/600w, .+ 800w, .+ 1200w/)
    expect(poster()).toHaveAttribute('fetchpriority', 'high')
    // 상태 알림 영역은 처음부터 있고 비어 있음
    expect(status()).toHaveTextContent('')
  })

  it('상호작용하면 3D를 불러오고, 지구가 보이면 정지 이미지를 흐리게 지운다', async () => {
    const { poster, status } = setup()
    fireEvent.pointerMove(window)
    await screen.findByTestId('canvas')
    expect(status()).toHaveTextContent('3D 지구 준비 중')
    act(() => seen.canvas?.onProgress?.(40))
    expect(status()).toHaveTextContent('지구를 불러오는 중 40%')
    expect(poster()).not.toHaveClass('opacity-0')

    act(() => seen.canvas?.onReady?.())
    expect(status()).toHaveTextContent('')
    expect(poster()).toHaveClass('opacity-0')
    fireEvent.transitionEnd(poster()!)
    expect(poster()).toBeNull()
  })

  it('상호작용이 없어도 잠시 뒤에는 3D를 불러온다', async () => {
    vi.useFakeTimers()
    setup()
    act(() => vi.advanceTimersByTime(IDLE_LOAD_MS - 1))
    expect(screen.queryByTestId('canvas')).toBeNull()
    act(() => vi.advanceTimersByTime(1))
    vi.useRealTimers()
    expect(await screen.findByTestId('canvas')).toBeInTheDocument()
  })

  it('데이터 절약 모드에서는 저절로 받지 않고 상호작용할 때만 3D를 불러온다', async () => {
    // jsdom에는 Network Information API가 없어 직접 정의
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: true },
    })
    try {
      vi.useFakeTimers()
      setup()
      act(() => vi.advanceTimersByTime(IDLE_LOAD_MS * 4))
      expect(screen.queryByTestId('canvas')).toBeNull()
      vi.useRealTimers()
      fireEvent.pointerDown(window)
      expect(await screen.findByTestId('canvas')).toBeInTheDocument()
    } finally {
      Reflect.deleteProperty(navigator, 'connection')
    }
  })

  it('페이지를 다 받고 잠시 뒤 한가할 때 3D 묶음과 텍스처를 미리 받아 두고, 그리지는 않는다', async () => {
    const idle = stubIdleCallback()
    vi.useFakeTimers()
    setup()
    // 첫 화면을 그리는 동안에는 미루고
    act(() => vi.advanceTimersByTime(PREFETCH_DELAY_MS - 1))
    expect(idle).toHaveLength(0)
    act(() => vi.advanceTimersByTime(1))
    expect(idle).toHaveLength(1)
    vi.useRealTimers()
    act(() => idle[0]())
    await vi.waitFor(() => expect(seen.preloadGlobe).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('canvas')).toBeNull()
  })

  it('데이터 절약 모드나 2G 회선에서는 미리 받지 않는다', () => {
    const idle = stubIdleCallback()
    vi.useFakeTimers()
    for (const connection of [
      { saveData: true },
      { effectiveType: 'slow-2g' },
    ]) {
      Object.defineProperty(navigator, 'connection', {
        configurable: true,
        value: connection,
      })
      try {
        const { unmount } = render(<GlobeViewport hintId="hint" />)
        act(() => vi.advanceTimersByTime(PREFETCH_DELAY_MS * 2))
        unmount()
      } finally {
        Reflect.deleteProperty(navigator, 'connection')
      }
    }
    expect(idle).toHaveLength(0)
  })

  it('페이지가 준비되기 전에 입력이 있었으면 기다리지 않고 3D를 불러온다', async () => {
    // EARLY_WAKE_SCRIPT가 남기는 표시
    Object.assign(window, { __terraNovaWoke: true })
    setup()
    expect(await screen.findByTestId('canvas')).toBeInTheDocument()
  })

  it('공유 링크로 열면 상태가 처음과 달라 정지 이미지 없이 바로 3D를 불러온다', async () => {
    window.history.replaceState(null, '', '/?s=abc')
    const { poster } = setup()
    expect(poster()).toBeNull()
    expect(await screen.findByTestId('canvas')).toBeInTheDocument()
  })

  it('3D가 뜨기 전에 누른 회전은 지구가 보이면 이어서 실행한다', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByRole('button', { name: '왼쪽으로 돌리기' }))
    await screen.findByTestId('canvas')
    expect(seen.api.rotate).not.toHaveBeenCalled()
    act(() => seen.canvas?.onReady?.())
    expect(seen.api.rotate.mock.calls).toEqual([[-STEP, 0]])
  })

  it('자동 회전은 지구가 보인 뒤에 시작해 정지 이미지와 같은 자리에서 바뀐다', async () => {
    const { autoRotate } = setup()
    expect(autoRotate()).toHaveAttribute('aria-pressed', 'true')
    fireEvent.pointerMove(window)
    await screen.findByTestId('canvas')
    expect(seen.canvas?.autoRotate).toBe(false)
    act(() => seen.canvas?.onReady?.())
    expect(seen.canvas?.autoRotate).toBe(true)
  })

  it('3D를 그리지 못하면 정지 이미지를 두고 이유를 알린다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    seen.fail = true
    const { poster, status } = setup()
    fireEvent.pointerMove(window)
    expect(
      await screen.findByText(/WebGL을 쓸 수 없어 3D 지구를 표시하지 못합니다/),
    ).toBe(status())
    expect(poster()).toBeInTheDocument()
  })

  it('오프라인이라 지구 자료를 받지 못하면 정지 이미지를 두고 오프라인이라고 알린다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    seen.fail = true
    const { poster, status } = setup()
    fireEvent.pointerMove(window)
    expect(
      await screen.findByText(/^오프라인이라 3D 지구 자료를 받지 못해/),
    ).toBe(status())
    expect(status()).not.toHaveTextContent('WebGL')
    expect(poster()).toBeInTheDocument()
  })

  it('지구가 보인 뒤에 3D가 멈춰도 정지 이미지를 다시 보여 준다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const user = userEvent.setup()
    const { poster, status } = setup()
    await wakeAndShow()
    fireEvent.transitionEnd(poster()!)
    expect(poster()).toBeNull()
    // 다시 그릴 때 오류가 나게 함
    seen.fail = true
    await user.click(screen.getByRole('button', { name: '구름' }))
    expect(
      await screen.findByText(/WebGL을 쓸 수 없어 3D 지구를 표시하지 못합니다/),
    ).toBe(status())
    expect(poster()).toBeInTheDocument()
    expect(poster()).not.toHaveClass('opacity-0')
  })

  it('화살표 키로 돌리고 +, − 키로 확대·축소하며, 자동 회전을 멈춘다', async () => {
    const user = userEvent.setup()
    const { globe, autoRotate } = setup()
    await wakeAndShow()
    globe.focus()
    await user.keyboard('{ArrowRight}{ArrowUp}+-')
    expect(seen.api.rotate.mock.calls).toEqual([
      [STEP, 0],
      [0, -STEP],
    ])
    expect(seen.api.zoom.mock.calls).toEqual([[0.8], [1.25]])
    expect(autoRotate()).toHaveAttribute('aria-pressed', 'false')
  })

  it('지구본 영역 안의 다른 요소에서 누른 키는 무시한다', async () => {
    setup()
    await wakeAndShow()
    fireEvent.keyDown(screen.getByTestId('canvas'), { key: 'ArrowLeft' })
    expect(seen.api.rotate).not.toHaveBeenCalled()
  })

  it('버튼으로도 돌리고 확대한다', async () => {
    const user = userEvent.setup()
    setup()
    await wakeAndShow()
    await user.click(screen.getByRole('button', { name: '왼쪽으로 돌리기' }))
    await user.click(screen.getByRole('button', { name: '남쪽으로 기울이기' }))
    await user.click(screen.getByRole('button', { name: '축소' }))
    expect(seen.api.rotate.mock.calls).toEqual([
      [-STEP, 0],
      [0, STEP],
    ])
    expect(seen.api.zoom).toHaveBeenCalledWith(1.25)
  })

  it('보기 버튼은 토글 묶음을 펼치고 접는다', async () => {
    const user = userEvent.setup()
    setup()
    const view = screen.getByRole('button', { name: '보기' })
    expect(view).toHaveAttribute('aria-expanded', 'false')
    await user.click(view)
    expect(view).toHaveAttribute('aria-expanded', 'true')
    const options = document.getElementById(
      view.getAttribute('aria-controls')!,
    )!
    expect(options).toContainElement(
      screen.getByRole('button', { name: '구름' }),
    )
  })

  it('구름·지점 토글은 눌림 상태를 알리고 장면에 전달한다', async () => {
    const user = userEvent.setup()
    setup()
    await wakeAndShow()
    const clouds = screen.getByRole('button', { name: '구름' })
    expect(clouds).toHaveAttribute('aria-pressed', 'true')
    await user.click(clouds)
    await user.click(screen.getByRole('button', { name: '지점' }))
    expect(clouds).toHaveAttribute('aria-pressed', 'false')
    expect(seen.canvas).toMatchObject({
      showClouds: false,
      showMarkers: false,
    })
  })

  it('항공·선박 토글은 눌림 상태를 알리고 장면에 전달한다', async () => {
    const user = userEvent.setup()
    setup()
    await wakeAndShow()
    const traffic = screen.getByRole('button', { name: '항공·선박' })
    expect(traffic).toHaveAttribute('aria-pressed', 'true')
    expect(seen.canvas).toMatchObject({ showTraffic: true })
    await user.click(traffic)
    expect(traffic).toHaveAttribute('aria-pressed', 'false')
    expect(seen.canvas).toMatchObject({ showTraffic: false })
  })

  it('오늘의 지구 토글을 켜면 사이트 안 자료를 불러와 기준 시각과 요약을 보여 주고, 끄면 감춘다', async () => {
    const today: TodayData = {
      fetchedAt: '2026-11-20T21:00:00Z',
      quakes: [
        {
          id: 'q1',
          time: Date.parse('2026-11-20T20:00:00Z'),
          mag: 6.6,
          depthKm: 68,
          lat: -6.02,
          lon: 131.46,
          place: 'Tual',
          tsunami: false,
        },
      ],
      kp: [{ time: '2026-11-20T18:00:00Z', kp: 2 }],
    }
    useToday.setState(useToday.getInitialState())
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(today)))
    // 자료를 받은 다음 날(오래된 자료 안내가 붙지 않는 때)
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-21T09:00:00Z'))
    setup()
    const toggle = screen.getByRole('button', { name: '오늘의 지구' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(useToday.getState().enabled).toBe(true)
    expect(
      await screen.findByText(
        '오늘의 지구 · 11월 20일 21:00 UTC 기준 · 지난 7일 지진 1회(최대 M6.6) · Kp 2.0 조용함',
      ),
    ).toBeInTheDocument()
    await userEvent.click(toggle)
    expect(screen.queryByText(/지난 7일 지진/)).toBeNull()
    vi.unstubAllGlobals()
  })

  it('자료가 이틀 넘게 갱신되지 않았으면 지구 아래 요약에도 알린다', async () => {
    useToday.setState(useToday.getInitialState())
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          fetchedAt: '2026-11-20T21:00:00Z',
          quakes: [],
          kp: [{ time: '2026-11-20T18:00:00Z', kp: 2 }],
        }),
      ),
    )
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-23T00:00:00Z'))
    setup()
    await userEvent.click(screen.getByRole('button', { name: '오늘의 지구' }))
    expect(
      await screen.findByText(/^오늘의 지구 · .+ · 오래된 자료$/),
    ).toBeInTheDocument()
  })

  it('인구 이동은 처음부터 켜져 있고, 해수면으로 도시가 잠기면 지구 아래에 이주 요약을 보여 준다', async () => {
    setup()
    const toggle = screen.getByRole('button', { name: '인구 이동' })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText(/^인구 이동 · /)).toBeNull()
    act(() => {
      useWorld.getState().setSeaLevel(6)
    })
    expect(
      await screen.findByText(/^인구 이동 · 해수면 이주 약 [\d.,]+백만 명$/),
    ).toBeInTheDocument()
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByText(/^인구 이동 · /)).toBeNull()
  })

  it('운항 요약을 보여 주고, 재해로 결항이 생기면 덧붙이며, 항공·선박을 끄면 감춘다', async () => {
    const user = userEvent.setup()
    setup()
    expect(
      screen.getByText('여객기 33편 · 화물기 4편 · 선박 11척'),
    ).toBeInTheDocument()
    act(() => useWorld.getState().setSeaLevel(10))
    expect(screen.getByText(/결항 \d+편/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '항공·선박' }))
    expect(
      screen.queryByText('여객기 33편 · 화물기 4편 · 선박 11척'),
    ).not.toBeInTheDocument()
  })

  it('운영체제의 동작 줄이기가 켜져 있으면 처음부터 자동 회전을 끄고, 정지 이미지를 바로 지운다', async () => {
    prefersReducedMotion(true)
    const { autoRotate, poster } = setup()
    expect(autoRotate()).toHaveAttribute('aria-pressed', 'false')
    await wakeAndShow()
    expect(seen.canvas).toMatchObject({
      autoRotate: false,
      reducedMotion: true,
    })
    expect(poster()).toBeNull()
  })

  it('영어로 바꾸면 이름도 영어다', () => {
    useLocale.setState({ locale: 'en' })
    const { globe, autoRotate } = setup({
      globe: 'Globe controls area',
      autoRotate: 'Auto-rotate',
    })
    expect(globe).toHaveAttribute('aria-roledescription', '3D globe')
    expect(autoRotate()).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Rotate left' }),
    ).toBeInTheDocument()
  })
})
