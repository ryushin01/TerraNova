import { useEffect, useState } from 'react'
import { render, screen } from '@testing-library/react'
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
            { id: 'a', label: '가', content: <Field /> },
            { id: 'b', label: '나', content: <p>나 내용</p> },
          ]}
        />
      )
    }
    render(<Stateful />)
    await user.type(screen.getByRole('textbox', { name: '메모' }), '기억')
    expect(effects).toEqual({ on: 1, off: 0 })

    await user.click(screen.getByRole('tab', { name: '나' }))
    // 가려지면 정리 함수가 불림 (타이머·구독이 멈춤)
    expect(effects).toEqual({ on: 1, off: 1 })
    expect(screen.queryByRole('textbox', { name: '메모' })).toBeNull()

    await user.click(screen.getByRole('tab', { name: '가' }))
    expect(effects).toEqual({ on: 2, off: 1 })
    expect(screen.getByRole('textbox', { name: '메모' })).toHaveValue('기억')
  })
})
