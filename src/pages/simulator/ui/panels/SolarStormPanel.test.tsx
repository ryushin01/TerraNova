// SolarStormPanel.tsx의 테스트입니다. 검사하는 주제: SolarStormPanel.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 사용자 입력 흉내(@testing-library/user-event): 클릭·타이핑·Tab 키를 실제 사용자처럼 차례로 일으킵니다. 이벤트 하나만 쏘는 fireEvent보다 실제 동작에 가깝습니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useWorld } from '../../model/world/store'
import { SolarStormPanel } from './SolarStormPanel'

describe('SolarStormPanel', () => {
  beforeEach(() => useWorld.getState().reset())

  it('세기를 골라 미리 보고, 태양 폭풍을 일으키면 도시별 피해를 보여 준다', async () => {
    const user = userEvent.setup()
    render(<SolarStormPanel />)
    const levels = screen.getByRole('group', { name: '폭풍 세기' })
    expect(within(levels).getByRole('radio', { name: /G5 극심/ })).toBeChecked()
    expect(screen.getByText(/정전 위험 도시 \d+곳/)).toBeInTheDocument()
    await user.click(within(levels).getByRole('radio', { name: /캐링턴급/ }))
    expect(screen.getByText(/그중 변압기 손상 \d+곳/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '태양 폭풍 일으키기' }))
    expect(screen.getByRole('status')).toHaveTextContent('캐링턴급 태양 폭풍')
    const damage = screen.getByRole('region', { name: '최근 태양 폭풍 피해' })
    expect(within(damage).getAllByRole('listitem')[0].textContent).toMatch(
      /레이캬비크.*지자기 위도 69°.*변압기 손상/,
    )
  })

  it('우주 기상 경보망이 있으면 경보로 막은 곳을 보여 준다', async () => {
    const user = userEvent.setup()
    useWorld
      .getState()
      .build('space-weather-shield', 'orbit', { instant: true })
    render(<SolarStormPanel />)
    expect(screen.getByText(/우주 기상 경보망이 하루 전에 알려/)).toBeVisible()
    await user.click(screen.getByRole('radio', { name: /캐링턴급/ }))
    await user.click(screen.getByRole('button', { name: '태양 폭풍 일으키기' }))
    const damage = screen.getByRole('region', { name: '최근 태양 폭풍 피해' })
    expect(within(damage).getAllByText('경보로 막음').length).toBeGreaterThan(0)
    expect(within(damage).queryByText('변압기 손상')).not.toBeInTheDocument()
  })

  it('경보망이 아직 짓는 중이면 보호 안내를 보여 주지 않는다', () => {
    useWorld.getState().build('space-weather-shield', 'orbit')
    render(<SolarStormPanel />)
    expect(
      screen.queryByText(/우주 기상 경보망이 하루 전에 알려/),
    ).not.toBeInTheDocument()
  })
})
