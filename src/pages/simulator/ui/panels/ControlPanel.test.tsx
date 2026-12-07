// ControlPanel.tsx의 테스트입니다. 검사하는 주제: ControlPanel.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 사용자 입력 흉내(@testing-library/user-event): 클릭·타이핑·Tab 키를 실제 사용자처럼 차례로 일으킵니다. 이벤트 하나만 쏘는 fireEvent보다 실제 동작에 가깝습니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ControlPanel } from './ControlPanel'

describe('ControlPanel', () => {
  it('탭으로 패널을 바꾼다', async () => {
    const user = userEvent.setup()
    render(<ControlPanel />)
    expect(screen.getByRole('tabpanel', { name: '해수면' })).toBeVisible()
    await user.click(screen.getByRole('tab', { name: '구조물' }))
    expect(screen.getByRole('tabpanel', { name: '구조물' })).toBeVisible()
    // 구조물 패널은 따로 받는 코드(lazy)라 조금 늦게 나타나므로 findByRole로 기다립니다
    expect(
      await screen.findByRole('group', { name: '거대 구조물' }),
    ).toBeInTheDocument()
  })
})
