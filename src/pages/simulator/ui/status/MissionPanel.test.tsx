// MissionPanel.tsx의 테스트입니다. 검사하는 주제: MissionPanel.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 사용자 입력 흉내(@testing-library/user-event): 클릭·타이핑·Tab 키를 실제 사용자처럼 차례로 일으킵니다. 이벤트 하나만 쏘는 fireEvent보다 실제 동작에 가깝습니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useWorld } from '../../model/world/store'
import { MissionPanel } from './MissionPanel'

describe('MissionPanel', () => {
  beforeEach(() => useWorld.getState().reset())

  it('미션을 시작하면 목표와 진행 상황을 보여 주고, 그만둘 수 있다', async () => {
    const user = userEvent.setup()
    render(<MissionPanel />)
    await user.click(
      screen.getByRole('button', { name: '2032년 소행성 막기 시작' }),
    )
    expect(screen.getByText(/목표: 충돌 전에 막아/)).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: '예정된 사건' })).toHaveTextContent(
      '도쿄',
    )
    await user.click(screen.getByRole('button', { name: '미션 그만두기' }))
    expect(useWorld.getState().mission).toBeNull()
    expect(
      screen.getByRole('button', { name: '2100년 해안 지키기 시작' }),
    ).toBeInTheDocument()
  })
})
