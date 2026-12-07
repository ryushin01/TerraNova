import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { PageTransition } from './PageTransition'

describe('PageTransition', () => {
  it('안의 화면을 그대로 그린다', () => {
    render(
      <PageTransition>
        <h1>화면</h1>
      </PageTransition>,
    )
    expect(screen.getByRole('heading', { name: '화면' })).toBeInTheDocument()
  })

  it('서버가 만드는 HTML에는 전환 표시를 넣지 않는다 (첫 방문에 전환이 돌면 입력이 막힘)', () => {
    const html = renderToString(
      <PageTransition>
        <h1>화면</h1>
      </PageTransition>,
    )
    expect(html).toBe('<h1>화면</h1>')
  })
})
