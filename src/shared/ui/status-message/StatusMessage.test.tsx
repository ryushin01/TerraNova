// StatusMessage.tsx의 테스트입니다. 검사하는 주제: StatusMessage.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).

import { render, screen } from '@testing-library/react'
import { StatusMessage } from './StatusMessage'

describe('StatusMessage', () => {
  it('빈 메시지여도 status 영역을 유지한다', () => {
    const { rerender } = render(<StatusMessage message="" />)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    rerender(<StatusMessage message="완료" />)
    expect(screen.getByRole('status')).toHaveTextContent('완료')
  })
})
