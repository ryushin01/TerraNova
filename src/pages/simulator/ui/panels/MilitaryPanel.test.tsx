// MilitaryPanel.tsx의 테스트입니다. 검사하는 주제: 위성·군사 패널.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 가짜 타이머(vi.useFakeTimers): setTimeout·setInterval의 시간을 테스트가 직접 넘깁니다(vi.advanceTimersByTime). 5초를 실제로 기다리지 않고도 "5초 뒤"를 검사할 수 있습니다. 끝나면 진짜 타이머로 되돌립니다.
// 사용자 입력 흉내(@testing-library/user-event): 클릭·타이핑·Tab 키를 실제 사용자처럼 차례로 일으킵니다. 이벤트 하나만 쏘는 fireEvent보다 실제 동작에 가깝습니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).
// act: 상태를 바꾸는 코드를 감싸면 React가 그에 따른 다시 그리기와 이펙트를 모두 끝낸 뒤에 다음 줄로 넘어갑니다.
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.

import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { militaryClock, useMilitary } from '../../model/military/store'
import { useWorld } from '../../model/world/store'
import { MilitaryPanel } from './MilitaryPanel'

const initial = useMilitary.getState()

beforeEach(() => {
  useMilitary.setState(initial, true)
  useWorld.getState().reset()
  militaryClock.t = 0
})

describe('위성·군사 패널', () => {
  it('종류별 표시를 끄고 켠다', async () => {
    const user = userEvent.setup()
    render(<MilitaryPanel />)
    const fleets = screen.getByRole('checkbox', { name: '함대' })
    expect(fleets).toBeChecked()
    await user.click(fleets)
    expect(fleets).not.toBeChecked()
    expect(useMilitary.getState().layers.fleets).toBe(false)
    // 전체를 끄면 종류 선택은 쓸 수 없음
    await user.click(
      screen.getByRole('checkbox', { name: '지구에 위성·군사 표시' }),
    )
    expect(screen.getByRole('checkbox', { name: '군사 위성' })).toBeDisabled()
  })

  it('정지궤도 위성을 고르면 궤도·고도·주기를 보여 준다', async () => {
    const user = userEvent.setup()
    render(<MilitaryPanel />)
    await user.selectOptions(
      screen.getByRole('combobox', { name: '위성·편대·함대 고르기' }),
      'gk2a',
    )
    const card = screen.getByRole('region', { name: '천리안위성 2A호' })
    expect(within(card).getByText('정지궤도(GEO)')).toBeInTheDocument()
    expect(within(card).getByText('민간 · 기상')).toBeInTheDocument()
    // 궤도 고도와 지금 고도가 같음
    expect(within(card).getAllByText('35,786 km')).toHaveLength(2)
    expect(within(card).getByText('23시간 56분')).toBeInTheDocument()
    expect(within(card).getByText('0.0°N 128.2°E')).toBeInTheDocument()
    expect(useMilitary.getState().selectedId).toBe('gk2a')
  })

  it('몰니야 궤도는 근지점·원지점을 따로 적는다', async () => {
    const user = userEvent.setup()
    render(<MilitaryPanel />)
    await user.selectOptions(screen.getByRole('combobox'), 'molniya-1')
    expect(
      screen.getByText('근지점 600 km · 원지점 39,700 km'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('일반 유형 (위치·위상은 설명용)'),
    ).toBeInTheDocument()
  })

  it('편대를 고르면 대형과 전환을 상태로 알린다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<MilitaryPanel />)
    await user.selectOptions(screen.getByRole('combobox'), 'flight-gen5')
    expect(
      screen.getByText('5세대 스텔스 전투기 (F-22 · F-35 · J-20 · Su-57)'),
    ).toBeInTheDocument()
    const card = screen.getByRole('region', { name: '5세대 스텔스 편대' })
    expect(within(card).getByRole('status')).toHaveTextContent(
      '핑거 포 대형을 유지하며 선회 중',
    )
    // 화면 16초: 핑거 포(14초 유지) → 라인 어브레스트로 바꾸는 중
    militaryClock.t = 16
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(within(card).getByRole('status')).toHaveTextContent(
      '핑거 포에서 라인 어브레스트(횡대)(으)로 대형 전환 중',
    )
    vi.useRealTimers()
  })

  it('함대는 구성과 속력을 보여 준다', async () => {
    const user = userEvent.setup()
    render(<MilitaryPanel />)
    await user.selectOptions(screen.getByRole('combobox'), 'fleet-sag')
    expect(screen.getByText(/전함 1 \(Iowa/)).toBeInTheDocument()
    expect(screen.getByText('22노트 · 41 km/h')).toBeInTheDocument()
    expect(
      within(screen.getByRole('region', { name: '전함 수상전투단' })).getByRole(
        'status',
      ),
    ).toHaveTextContent('종렬 진형')
  })

  it('훈련 장면을 레이블 있는 체크 상자로 끄고 켜고, 지금 진행 요약을 보여 준다', async () => {
    const user = userEvent.setup()
    render(<MilitaryPanel />)
    const korea = screen.getByRole('checkbox', {
      name: '대한민국 상공 공군 편대 비행',
    })
    expect(korea).toBeChecked()
    expect(korea).toHaveAccessibleDescription(/곡예 비행 편대/)
    const list = screen.getByRole('list', { name: '훈련' })
    expect(list.textContent).toMatch(/태평양 연합 훈련: 항공기 20기 · 함정 7척/)
    expect(list.textContent).toMatch(/헬기 갑판 대기/)
    await user.click(korea)
    expect(useMilitary.getState().exercises.korea).toBe(false)
    expect(list).not.toHaveTextContent('대한민국 상공')
    await user.click(korea)
    expect(useMilitary.getState().exercises.korea).toBe(true)
  })

  it('화산재가 훈련 공역에 닿으면 비행 중단을 상태로 알린다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    render(<MilitaryPanel />)
    act(() => useWorld.getState().triggerEruption('kilauea', 5))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    const section = screen.getByRole('region', { name: '훈련 장면' })
    expect(within(section).getByRole('status')).toHaveTextContent(
      '훈련 변화: 태평양 연합 훈련: 화산재로 비행 중단',
    )
    vi.useRealTimers()
  })

  it('훈련 편대를 고르면 그 장면 이름으로 묶여 있고 정보 카드가 나온다', async () => {
    const user = userEvent.setup()
    render(<MilitaryPanel />)
    await user.selectOptions(screen.getByRole('combobox'), 'ex-aerobatic')
    const card = screen.getByRole('region', {
      name: '곡예 비행 편대 (훈련기 8기)',
    })
    expect(within(card).getByText(/T-50/)).toBeInTheDocument()
    expect(within(card).getByRole('status').textContent).toMatch(/V자/)
    expect(
      screen.getByRole('group', { name: '대한민국 상공 공군 편대 비행' }),
    ).toBeInTheDocument()
  })
})
