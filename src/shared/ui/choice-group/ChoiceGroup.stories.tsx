// ChoiceGroup의 스토리입니다. 스토리 = 컴포넌트를 앱 밖에서 따로 띄워 보는 한 장면(상태)입니다. Storybook에서 눈으로 확인하고, 같은 스토리가 자동 테스트(브라우저에서 그리기 + 접근성 검사 axe)와 시각 회귀의 대상이 됩니다.
// 파일의 모양(CSF): 기본 내보내기(meta)가 "어느 컴포넌트의 스토리인지"와 공통 설정을 정하고, 이름 붙여 내보낸 것 하나하나가 스토리입니다(여기서는 Default).

import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { ChoiceGroup } from './ChoiceGroup'

function Demo() {
  const [value, setValue] = useState<'low' | 'mid' | 'high'>('mid')
  return (
    <ChoiceGroup
      legend="배출 시나리오"
      value={value}
      onChange={setValue}
      columns={3}
      choices={[
        { value: 'low', label: '저배출', hint: 'SSP1-2.6' },
        { value: 'mid', label: '중간', hint: 'SSP2-4.5' },
        { value: 'high', label: '고배출', hint: 'SSP5-8.5' },
      ]}
    />
  )
}

const meta = { title: 'shared/ChoiceGroup', component: Demo } satisfies Meta<
  typeof Demo
>
export default meta
export const Default: StoryObj<typeof meta> = {}
