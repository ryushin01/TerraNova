// 지구를 떠나 우주 지도로 가는 길: 닿지 않으면 머물고, 닿으면 빛줄기로 덮은 뒤 떠나며, 우주에서 돌아오면 덮인 채 시작해 걷히는지 봅니다.

import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLeave } from './useLeave'
import { Warp } from './warp/Warp'

const head = vi.hoisted(() => vi.fn<() => Promise<{ ok: boolean }>>())
vi.mock('@/shared/api', () => ({ http: { head } }))
// jsdom은 다른 문서로 넘어가지 못하므로, 떠나는 주소를 같은 문서의 해시로 바꿔 봄
vi.mock('@/shared/config', () => ({
  COSMOS: '/cosmos/',
  COSMOS_PATH: '#cosmos',
}))

let still = false
const frames: FrameRequestCallback[] = []
/** 쌓인 프레임을 시각 time(ms)에 한 번씩 그림 */
const draw = (time: number) => {
  for (const run of frames.splice(0)) run(time)
}
const drawn = vi.fn<() => void>()
/** 그리라는 부름을 세는 가짜 2D 붓 */
const brush = new Proxy(
  {},
  {
    get: (_, name) =>
      name === 'createImageData'
        ? (width: number, height: number) => ({
            data: new Uint8ClampedArray(width * height * 4),
          })
        : name === 'drawImage'
          ? drawn
          : () => ({ addColorStop: () => {} }),
    set: () => true,
  },
)

function Trip({ onStay }: { onStay: () => void }) {
  const { phase, leave } = useLeave(onStay)
  return (
    <>
      <button type="button" onClick={() => void leave()}>
        떠나기
      </button>
      {phase && <Warp phase={phase} label={`빛줄기 ${phase}`} />}
    </>
  )
}
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const press = async () => {
  act(() => screen.getByRole('button', { name: '떠나기' }).click())
  await pass(0)
}

beforeEach(() => {
  still = false
  frames.length = 0
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) =>
    frames.push(run),
  )
  vi.stubGlobal('cancelAnimationFrame', () => (frames.length = 0))
  vi.stubGlobal('matchMedia', () => ({
    matches: still,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value: () => brush,
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  drawn.mockClear()
  window.history.replaceState(null, '', '/')
})

describe('지구를 떠나기', () => {
  it.each([
    ['없는 주소면', () => Promise.resolve({ ok: false })],
    ['연결이 끊겼으면', () => Promise.reject(new Error('끊김'))],
  ])('%s 머문다', async (_, answer) => {
    head.mockImplementation(answer)
    const stay = vi.fn<() => void>()
    render(<Trip onStay={stay} />)
    await press()
    expect(stay).toHaveBeenCalledOnce()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('닿으면 빛줄기로 덮은 뒤 우주 지도로 간다', async () => {
    head.mockResolvedValue({ ok: true })
    render(<Trip onStay={() => {}} />)
    await press()
    expect(screen.getByRole('status')).toHaveTextContent('빛줄기 leave')
    act(() => draw(performance.now() + 500))
    expect(drawn).toHaveBeenCalled()
    expect(window.location.hash).toBe('')
    await pass(1100)
    expect(window.location.hash).toBe('#cosmos')
    // 뒤로 가기로 되살아난 화면에서는 덮개를 걷음
    act(() => {
      window.dispatchEvent(
        new PageTransitionEvent('pageshow', { persisted: true }),
      )
    })
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('우주에서 돌아오면 덮인 채 시작해 걷히고, 주소를 정리한다', async () => {
    window.history.replaceState(null, '', '/weather?from=cosmos&layer=wind')
    render(<Trip onStay={() => {}} />)
    await pass(1)
    expect(screen.getByRole('status')).toHaveTextContent('빛줄기 arrive')
    expect(window.location.search).toBe('?layer=wind')
    act(() => draw(performance.now() + 300))
    act(() => draw(performance.now() + 2000))
    await pass(1300)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('동작 줄이기면 빛줄기를 그리지 않는다', async () => {
    still = true
    head.mockResolvedValue({ ok: true })
    const { container } = render(<Trip onStay={() => {}} />)
    await press()
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(container.querySelector('canvas')).toBeNull()
  })
})
