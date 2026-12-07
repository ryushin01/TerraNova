// AppErrorPage.tsx의 테스트입니다. 검사하는 주제: AppErrorPage.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 사용자 입력 흉내(@testing-library/user-event): 클릭·타이핑·Tab 키를 실제 사용자처럼 차례로 일으킵니다. 이벤트 하나만 쏘는 fireEvent보다 실제 동작에 가깝습니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).
// 감시(vi.spyOn): 있는 함수를 그대로 두거나 가짜로 바꾸면서 "불렸는지, 무엇으로 불렸는지"를 기록합니다.
// 가짜 함수(vi.fn): 콜백 자리에 넣어 불린 횟수와 인자를 확인합니다.

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppErrorPage } from './AppErrorPage'

describe('AppErrorPage', () => {
  it('오류를 알리고 다시 시도·처음 화면으로 갈 수 있게 하며, 원인은 콘솔에 남긴다', async () => {
    const error = new Error('패널 오류')
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const reset = vi.fn()
    render(<AppErrorPage error={error} reset={reset} />)
    expect(
      screen.getByRole('heading', { level: 1, name: '문제가 생겼습니다' }),
    ).toBeInTheDocument()
    expect(logged).toHaveBeenCalledWith(error)
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(reset).toHaveBeenCalledOnce()
    expect(screen.getByRole('link', { name: '처음 화면으로' })).toHaveAttribute(
      'href',
      '/',
    )
    expect(document.title).toBe('문제가 생겼습니다 · TerraNova')
    logged.mockRestore()
  })
})
