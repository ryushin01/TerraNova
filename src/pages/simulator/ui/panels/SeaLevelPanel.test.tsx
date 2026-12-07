// SeaLevelPanel.tsx의 테스트입니다. 검사하는 주제: SeaLevelPanel.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 사용자 입력 흉내(@testing-library/user-event): 클릭·타이핑·Tab 키를 실제 사용자처럼 차례로 일으킵니다. 이벤트 하나만 쏘는 fireEvent보다 실제 동작에 가깝습니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.

import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useWorld } from '../../model/world/store'
import { SeaLevelPanel } from './SeaLevelPanel'

describe('SeaLevelPanel', () => {
  beforeEach(() => useWorld.getState().reset())

  it('해수면을 올리면 침수 도시가 목록에 나온다', () => {
    render(<SeaLevelPanel />)
    expect(
      screen.getByRole('button', { name: /암스테르담.*보호 중/ }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /도쿄/ }),
    ).not.toBeInTheDocument()
    fireEvent.change(
      screen.getByRole('slider', { name: '해수면 (2020년 대비)' }),
      { target: { value: '3.5' } },
    )
    expect(useWorld.getState().seaLevel).toBe(3.5)
    expect(
      screen.getByRole('button', { name: /도쿄.*침수/ }),
    ).toBeInTheDocument()
  })

  it('빙상 바로가기와 시나리오를 고른다', async () => {
    render(<SeaLevelPanel />)
    await userEvent.click(
      screen.getByRole('button', { name: /남극 빙상 전부/ }),
    )
    expect(useWorld.getState().seaLevel).toBe(58)
    await userEvent.click(screen.getByRole('radio', { name: /고배출/ }))
    expect(useWorld.getState().scenario).toBe('high')
  })

  it('2100년 시나리오 비교를 펼치면 네 시나리오가 표로 나오고, 고른 시나리오에 "지금"이 붙는다', async () => {
    render(<SeaLevelPanel />)
    await userEvent.click(screen.getByText('2100년 시나리오 비교'))
    const table = screen.getByRole('table', { name: /시나리오별 2100년/ })
    // 머리줄 1 + 시나리오 4
    expect(within(table).getAllByRole('row')).toHaveLength(5)
    expect(
      within(table).getByRole('rowheader', { name: '중간 지금' }),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: /빙상 붕괴/ }))
    expect(
      within(table).getByRole('rowheader', { name: '빙상 붕괴 지금' }),
    ).toBeInTheDocument()
    expect(
      within(table).getByRole('row', { name: /빙상 붕괴.*\+1\.\d{2}m/ }),
    ).toBeInTheDocument()
  })

  it('2100년이 지나면 비교 대신 안내 글을 보여 준다', async () => {
    useWorld.setState({ year: 2101 })
    render(<SeaLevelPanel />)
    await userEvent.click(screen.getByText('2100년 시나리오 비교'))
    expect(screen.getByText(/2100년이 지나/)).toBeInTheDocument()
  })
})
