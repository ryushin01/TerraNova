// BuildPanel.tsx의 테스트입니다. 검사하는 주제: BuildPanel.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 사용자 입력 흉내(@testing-library/user-event): 클릭·타이핑·Tab 키를 실제 사용자처럼 차례로 일으킵니다. 이벤트 하나만 쏘는 fireEvent보다 실제 동작에 가깝습니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useWorld } from '../../model/world/store'
import { BuildPanel } from './BuildPanel'

describe('BuildPanel', () => {
  beforeEach(() => useWorld.getState().reset())

  it('도시를 골라 방조제를 짓는다', async () => {
    const user = userEvent.setup()
    render(<BuildPanel />)
    await user.selectOptions(
      screen.getByRole('combobox', { name: '설치할 도시' }),
      'tokyo',
    )
    await user.click(screen.getByRole('button', { name: /해안 방조제 짓기/ }))
    expect(useWorld.getState().structures[0]).toMatchObject({
      kind: 'sea-wall',
      siteId: 'tokyo',
    })
    expect(screen.getByRole('status')).toHaveTextContent(
      '도쿄에 해안 방조제 건설을 시작했습니다',
    )
    expect(screen.getByText(/완공 예정/)).toBeInTheDocument()
  })

  it('같은 곳을 빠르게 두 번 눌러도 한 번만 짓는다', async () => {
    const user = userEvent.setup()
    render(<BuildPanel />)
    await user.dblClick(
      screen.getByRole('button', { name: /해안 방조제 짓기/ }),
    )
    expect(useWorld.getState().structures).toHaveLength(1)
  })

  it('예산이 모자라면 버튼을 막고 이유를 알린다', async () => {
    const user = userEvent.setup()
    render(<BuildPanel />)
    await user.click(screen.getByRole('radio', { name: /L1 우주 차양/ }))
    const button = screen.getByRole('button', { name: /L1 우주 차양 짓기/ })
    expect(button).toBeDisabled()
    expect(button).toHaveAccessibleDescription(/모자랍니다/)
  })
})
