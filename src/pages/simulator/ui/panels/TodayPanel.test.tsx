// TodayPanel.tsx의 테스트입니다. 검사하는 주제: TodayPanel.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 사용자 입력 흉내(@testing-library/user-event): 클릭·타이핑·Tab 키를 실제 사용자처럼 차례로 일으킵니다. 이벤트 하나만 쏘는 fireEvent보다 실제 동작에 가깝습니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).
// 전역 가짜(vi.stubGlobal): fetch·navigator 같은 브라우저 전역을 테스트용 가짜로 바꿉니다. 끝나면 vi.unstubAllGlobals로 되돌립니다.
// 가짜 함수(vi.fn): 콜백 자리에 넣어 불린 횟수와 인자를 확인합니다.
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useToday } from '../../model/today/store'
import type { TodayData, TodayQuake } from '../../model/today/today'
import { TodayPanel } from './TodayPanel'

const quake = (
  id: string,
  mag: number,
  extra: Partial<TodayQuake> = {},
): TodayQuake => ({
  id,
  time: Date.parse('2026-11-18T15:31:00Z'),
  mag,
  depthKm: 68,
  lat: -6,
  lon: 131,
  place: `place ${id}`,
  tsunami: false,
  ...extra,
})

const data: TodayData = {
  fetchedAt: '2026-11-20T21:00:00Z',
  quakes: [
    ...Array.from({ length: 11 }, (_, i) => quake(`small${i}`, 4.5 + i * 0.01)),
    quake('big', 6.6, {
      place: '149 km WSW of Tual, Indonesia',
      tsunami: true,
    }),
  ],
  kp: [
    { time: '2026-11-20T03:00:00Z', kp: 5.33 },
    { time: '2026-11-20T18:00:00Z', kp: 7 },
  ],
}

describe('TodayPanel', () => {
  beforeEach(() => useToday.setState(useToday.getInitialState()))
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('열면 자료를 불러와 기준 시각·출처·Kp와 큰 지진 10개를 보여 준다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(data)))
    render(<TodayPanel />)
    expect(
      screen.getByRole('heading', { name: '오늘의 지구' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('11월 20일 21:00 UTC 기준'),
    ).toBeInTheDocument()
    expect(screen.getByText('Kp 7.0 · G3 강한 지자기 폭풍')).toBeInTheDocument()
    expect(screen.getByText('24시간 최대 Kp 7.0')).toBeInTheDocument()
    expect(screen.getByText('모두 12회 · 큰 순서 10개')).toBeInTheDocument()
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(10)
    expect(items[0]).toHaveTextContent('M6.6 149 km WSW of Tual, Indonesia')
    expect(items[0]).toHaveTextContent('11월 18일 15:31 UTC · 깊이 68km')
    expect(items[0]).toHaveTextContent('쓰나미 정보')
    const usgs = screen.getByRole('link', { name: /USGS/ })
    expect(usgs).toHaveAttribute('target', '_blank')
    expect(usgs).toHaveAttribute('rel', 'noopener noreferrer')
    expect(usgs).toHaveAccessibleName(/새 창/)
  })

  it('지진을 고르면 지구에 표시를 켜고 그쪽으로 카메라를 보낸다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(data)))
    render(<TodayPanel />)
    await userEvent.click(
      // 보이는 글자(장소·시각·깊이)가 모두 이름에 들어감 (WCAG 2.5.3 레이블 속 이름)
      await screen.findByRole('button', {
        name: /^M6\.6 149 km WSW of Tual, Indonesia.*11월 18일 15:31 UTC · 깊이 68km.*지구에서 보기$/,
      }),
    )
    expect(useToday.getState()).toMatchObject({ enabled: true, focusId: 'big' })
  })

  it('지구에 표시 확인란으로 켜고 끈다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(data)))
    render(<TodayPanel />)
    const box = screen.getByRole('checkbox', { name: '지구에 표시' })
    await userEvent.click(box)
    expect(useToday.getState().enabled).toBe(true)
    await userEvent.click(box)
    expect(useToday.getState().enabled).toBe(false)
  })

  it('자료 파일을 받지 못하면 넣어 둔 스냅숏으로 대신 보여 주고 알리며, 다시 시도할 수 있다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('', { status: 404 })),
    )
    render(<TodayPanel />)
    await waitFor(() =>
      expect(
        screen.getByText(/^오프라인 자료로 표시 중/, {
          selector: '[role="status"]',
        }),
      ).toBeInTheDocument(),
    )
    // 스냅숏도 지진 목록을 보여 줌
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(data)))
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(
      await screen.findByText('11월 20일 21:00 UTC 기준'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/^오프라인 자료로 표시 중/)).toBeNull()
  })

  it('자료가 이틀 넘게 갱신되지 않았으면 마지막 갱신 시각과 함께 상태로 알린다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(data)))
    // 자료 기준 시각(11월 20일 21:00)에서 48시간을 1분 넘김
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-22T21:01:00Z'))
    render(<TodayPanel />)
    expect(
      await screen.findByText(
        /^자료가 오래됐습니다\. 마지막 갱신 11월 20일 21:00 UTC/,
        {
          selector: '[role="status"]',
        },
      ),
    ).toBeInTheDocument()
  })

  it('갱신한 지 이틀이 안 됐으면 오래됐다는 안내가 없다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(data)))
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-22T21:00:00Z'))
    render(<TodayPanel />)
    await screen.findByText('11월 20일 21:00 UTC 기준')
    expect(screen.queryByText(/^자료가 오래됐습니다/)).toBeNull()
  })
})
