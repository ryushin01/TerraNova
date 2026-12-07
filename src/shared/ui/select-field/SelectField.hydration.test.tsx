// 사전 렌더링한 셀렉트를 하이드레이션 전에 바꿨을 때 고른 값이 살아남는지, 목록에 없는 값은 무시하는지 봅니다.
// 방식은 RangeField.hydration.test.tsx와 같습니다: 서버 HTML → 머리 스크립트 → 사용자 입력 → hydrateRoot.
import { act, useState } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { screen } from '@testing-library/react'
import { SelectField } from './SelectField'
import { EARLY_INPUT_SCRIPT, finishEarlyInput } from '@/shared/lib'

const OPTIONS = [
  { value: 'seoul', label: '서울' },
  { value: 'busan', label: '부산' },
]

function Field() {
  const [value, setValue] = useState('seoul')
  return (
    <SelectField
      label="도시"
      value={value}
      options={OPTIONS}
      onChange={setValue}
    />
  )
}

afterEach(() => {
  finishEarlyInput()
  document.body.innerHTML = ''
})

/** 서버 HTML을 넣고 머리 스크립트를 돌린 뒤, 하이드레이션 전에 select의 값을 바꾸고 React를 붙입니다 */
async function hydrateAfterChoosing(early: string) {
  const container = document.createElement('div')
  container.innerHTML = renderToString(<Field />)
  document.body.append(container)
  new Function(EARLY_INPUT_SCRIPT)()
  const select = screen.getByRole('combobox', { name: '도시' })
  // 목록에 없는 값은 브라우저가 받지 않으므로 기록을 직접 넣어 흉내 냅니다(조작된 기록)
  if (OPTIONS.some((o) => o.value === early)) {
    Object.assign(select, { value: early })
    select.dispatchEvent(new Event('change', { bubbles: true }))
  } else {
    Object.assign(window.__terraNovaEarlyInput ?? {}, { [select.id]: early })
  }
  await act(async () => {
    hydrateRoot(container, <Field />)
  })
}

it('하이드레이션 전에 고른 값을 준비된 뒤에도 유지한다', async () => {
  await hydrateAfterChoosing('busan')
  expect(screen.getByRole('combobox', { name: '도시' })).toHaveValue('busan')
})

it('목록에 없는 값이 적혀 있으면 무시하고 처음 값을 둔다', async () => {
  await hydrateAfterChoosing('nowhere')
  expect(screen.getByRole('combobox', { name: '도시' })).toHaveValue('seoul')
})
