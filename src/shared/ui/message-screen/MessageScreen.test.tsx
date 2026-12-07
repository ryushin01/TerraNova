// MessageScreen.tsx의 테스트입니다. 검사하는 주제: MessageScreen.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).

import { render, screen } from '@testing-library/react'
import { MessageScreen } from './MessageScreen'

describe('MessageScreen', () => {
  it('제목(h1)·설명과 동작을 머리말·본문 랜드마크 안에 둔다', () => {
    render(
      <MessageScreen
        label="404"
        title="페이지를 찾을 수 없습니다"
        description="주소를 확인하세요."
        tagline="지구 환경·재해 대응 시뮬레이터"
      >
        <a href="/">처음 화면으로</a>
      </MessageScreen>,
    )
    expect(screen.getByRole('banner')).toHaveTextContent('TerraNova')
    const main = screen.getByRole('main')
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: '페이지를 찾을 수 없습니다',
      }),
    ).toBeInTheDocument()
    expect(main).toHaveTextContent('주소를 확인하세요.')
    expect(screen.getByRole('link', { name: '처음 화면으로' })).toHaveAttribute(
      'href',
      '/',
    )
  })
})
