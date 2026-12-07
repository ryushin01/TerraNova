// Tabs.tsx의 테스트입니다. 검사하는 주제: Tabs.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 사용자 입력 흉내(@testing-library/user-event): 클릭·타이핑·Tab 키를 실제 사용자처럼 차례로 일으킵니다. 이벤트 하나만 쏘는 fireEvent보다 실제 동작에 가깝습니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).

import { useEffect, useState } from 'react'
import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import userEvent from '@testing-library/user-event'
import { Tabs, tabColumns } from './Tabs'

const items = [
  { id: 'a', label: '가', content: <p>가 내용</p> },
  { id: 'b', label: '나', content: <p>나 내용</p> },
  { id: 'c', label: '다', content: <p>다 내용</p> },
]

function Demo() {
  const [value, setValue] = useState('a')
  return <Tabs label="테스트" items={items} value={value} onChange={setValue} />
}

describe('Tabs', () => {
  it('탭 수에 따라 한 줄에 놓을 칸 수를 정한다 (한 칸이 너무 좁아지지 않게 최대 4칸)', () => {
    expect([1, 3, 4, 5, 6, 8, 9, 10, 12].map(tabColumns)).toEqual([
      1, 3, 4, 3, 3, 4, 3, 4, 4,
    ])
  })

  it('선택 상태와 패널 연결을 표시한다', () => {
    render(<Demo />)
    const tab = screen.getByRole('tab', { name: '가' })
    expect(tab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: '나' })).toHaveAttribute(
      'aria-selected',
      'false',
    )
    expect(screen.getByRole('tabpanel', { name: '가' })).toHaveTextContent(
      '가 내용',
    )
  })

  it('화살표·Home·End로 이동하고 roving tabindex를 유지한다', async () => {
    const user = userEvent.setup()
    render(<Demo />)
    await user.tab()
    expect(screen.getByRole('tab', { name: '가' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: '나' })).toHaveFocus()
    expect(screen.getByRole('tab', { name: '나' })).toHaveAttribute(
      'tabindex',
      '0',
    )
    expect(screen.getByRole('tab', { name: '가' })).toHaveAttribute(
      'tabindex',
      '-1',
    )
    await user.keyboard('{End}')
    expect(screen.getByRole('tab', { name: '다' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: '가' })).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: '다' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  it('가려진 탭의 이펙트는 쉬고, 다시 보이면 입력값을 그대로 둔 채 이어서 돈다', async () => {
    const user = userEvent.setup()
    const effects = { on: 0, off: 0 }
    function Field() {
      const [text, setText] = useState('')
      useEffect(() => {
        effects.on += 1
        return () => {
          effects.off += 1
        }
      }, [])
      return (
        <label>
          메모
          <input value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      )
    }
    function Stateful() {
      const [value, setValue] = useState('a')
      return (
        <Tabs
          label="테스트"
          value={value}
          onChange={setValue}
          items={[
            { id: 'a', label: '가', content: <p>가 내용</p> },
            { id: 'b', label: '나', content: <Field /> },
          ]}
        />
      )
    }
    render(<Stateful />)
    // 처음에 가려져 있는 탭: 보이기 전에는 이펙트가 돌지 않음
    expect(effects).toEqual({ on: 0, off: 0 })
    await user.click(screen.getByRole('tab', { name: '나' }))
    await user.type(screen.getByRole('textbox', { name: '메모' }), '기억')
    expect(effects).toEqual({ on: 1, off: 0 })

    await user.click(screen.getByRole('tab', { name: '가' }))
    // 가려지면 정리 함수가 불림 (타이머·구독이 멈춤)
    expect(effects).toEqual({ on: 1, off: 1 })
    expect(screen.queryByRole('textbox', { name: '메모' })).toBeNull()

    await user.click(screen.getByRole('tab', { name: '나' }))
    expect(effects).toEqual({ on: 2, off: 1 })
    expect(screen.getByRole('textbox', { name: '메모' })).toHaveValue('기억')
  })

  it('처음 보이는 탭은 첫 화면과 함께 살아나도록 감싸지 않는다 (서버 HTML에 경계 표시가 없음)', () => {
    const html = renderToString(<Demo />)
    expect(html).toContain('가 내용')
    expect(html).not.toContain('나 내용')
    // <Activity> 경계는 서버 HTML에 주석 표시(<!--&-->)를 남김
    expect(html.split('가 내용')[0]).not.toContain('<!--&-->')
  })
})
