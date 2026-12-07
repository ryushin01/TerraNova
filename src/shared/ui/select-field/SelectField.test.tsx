// SelectField.tsx의 테스트입니다. 검사하는 주제: SelectField.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 사용자 입력 흉내(@testing-library/user-event): 클릭·타이핑·Tab 키를 실제 사용자처럼 차례로 일으킵니다. 이벤트 하나만 쏘는 fireEvent보다 실제 동작에 가깝습니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).
// 가짜 함수(vi.fn): 콜백 자리에 넣어 불린 횟수와 인자를 확인합니다.

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SelectField } from './SelectField'

describe('SelectField', () => {
  it('선택 값을 전달한다', async () => {
    const onChange = vi.fn()
    render(
      <SelectField
        label="화산"
        value="a"
        onChange={onChange}
        options={[
          { value: 'a', label: '가', group: '아시아' },
          { value: 'b', label: '나', group: '유럽' },
        ]}
      />,
    )
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: '화산' }),
      'b',
    )
    expect(onChange).toHaveBeenCalledWith('b')
    expect(screen.getByRole('group', { name: '유럽' })).toBeInTheDocument()
  })

  it('기본 화살표 대신 꾸밈 화살표를 오른쪽 여백 안에 그린다', () => {
    const { container } = render(
      <SelectField
        label="지점"
        value="a"
        onChange={() => {}}
        options={[{ value: 'a', label: '가' }]}
      />,
    )
    const select = screen.getByRole('combobox', { name: '지점' })
    expect(select).toHaveClass('appearance-none', 'pl-3', 'pr-9')
    const arrow = container.querySelector('svg')
    expect(arrow).toHaveAttribute('aria-hidden', 'true')
    expect(arrow).toHaveClass(
      'pointer-events-none',
      'right-[calc(0.75rem+1px)]',
    )
  })
})
