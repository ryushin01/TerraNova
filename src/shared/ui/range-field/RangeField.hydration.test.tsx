// 사전 렌더링한 슬라이더를 하이드레이션 전에 움직였을 때 값이 살아남는지 봅니다(느린 기기에서 실제로 입력이 사라지던 문제).
// 실제 페이지처럼: 서버 HTML(renderToString)을 넣고 → 머리 스크립트(EARLY_INPUT_SCRIPT)를 돌리고 → 사용자가 값을 바꾼 뒤 → hydrateRoot로 React를 붙입니다.
import { act, useState } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { screen } from '@testing-library/react'
import { RangeField } from './RangeField'
import { EARLY_INPUT_SCRIPT, finishEarlyInput } from '@/shared/lib'

function Field() {
  const [value, setValue] = useState(0)
  return (
    <RangeField
      label="해수면"
      value={value}
      min={0}
      max={10}
      onChange={setValue}
      valueText={`${value} m`}
    />
  )
}

afterEach(() => {
  finishEarlyInput()
  document.body.innerHTML = ''
})

it('하이드레이션 전에 움직인 슬라이더 값을 준비된 뒤에도 유지한다', async () => {
  const container = document.createElement('div')
  container.innerHTML = renderToString(<Field />)
  document.body.append(container)
  // 문서 머리의 인라인 스크립트와 같은 코드를 실행
  new Function(EARLY_INPUT_SCRIPT)()

  const slider = screen.getByRole('slider', { name: '해수면' })
  slider.setAttribute('value', '4')
  Object.assign(slider, { value: '4' })
  slider.dispatchEvent(new Event('input', { bubbles: true }))

  await act(async () => {
    hydrateRoot(container, <Field />)
  })
  expect(screen.getByRole('slider', { name: '해수면' })).toHaveValue('4')
  expect(screen.getByRole('slider', { name: '해수면' })).toHaveAttribute(
    'aria-valuetext',
    '4 m',
  )
})

it('하이드레이션이 끝난 뒤(finishEarlyInput)에는 입력을 더 적지 않는다', () => {
  new Function(EARLY_INPUT_SCRIPT)()
  finishEarlyInput()
  const input = document.createElement('input')
  input.id = 'late'
  document.body.append(input)
  input.dispatchEvent(new Event('input', { bubbles: true }))
  expect(window.__terraNovaEarlyInput).toBeUndefined()
})
