// HazardPanel.tsx의 테스트입니다. 검사하는 주제: HazardPanel.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 사용자 입력 흉내(@testing-library/user-event): 클릭·타이핑·Tab 키를 실제 사용자처럼 차례로 일으킵니다. 이벤트 하나만 쏘는 fireEvent보다 실제 동작에 가깝습니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useWorld } from '../../model/world/store'
import { HazardPanel } from './HazardPanel'

describe('HazardPanel', () => {
  beforeEach(() => useWorld.getState().reset())

  it('산불과 가뭄을 일으키고, 가뭄 중에는 버튼을 막는다', async () => {
    const user = userEvent.setup()
    render(<HazardPanel />)
    await user.selectOptions(
      screen.getByRole('combobox', { name: '지역' }),
      'california',
    )
    await user.click(
      screen.getByRole('button', { name: '캘리포니아 산불 일으키기' }),
    )
    expect(
      screen
        .getByRole('region', { name: '산불' })
        .querySelector('[role=status]'),
    ).toHaveTextContent('대형 산불')
    await user.click(screen.getByRole('radio', { name: /극심/ }))
    await user.click(
      screen.getByRole('button', { name: '캘리포니아 가뭄 일으키기' }),
    )
    expect(useWorld.getState().droughts[0]).toMatchObject({
      regionId: 'california',
      severity: 3,
    })
    expect(
      screen.getByRole('button', { name: '캘리포니아 가뭄 진행 중' }),
    ).toBeDisabled()
  })
})
