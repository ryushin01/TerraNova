// RangeField의 스토리입니다. 스토리 = 컴포넌트를 앱 밖에서 따로 띄워 보는 한 장면(상태)입니다. Storybook에서 눈으로 확인하고, 같은 스토리가 자동 테스트(브라우저에서 그리기 + 접근성 검사 axe)와 시각 회귀의 대상이 됩니다.
// 파일의 모양(CSF): 기본 내보내기(meta)가 "어느 컴포넌트의 스토리인지"와 공통 설정을 정하고, 이름 붙여 내보낸 것 하나하나가 스토리입니다(여기서는 Default).

import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { RangeField } from './RangeField'

function Demo() {
  const [value, setValue] = useState(1.2)
  return (
    <RangeField
      label="해수면"
      value={value}
      min={0}
      max={80}
      step={0.1}
      onChange={setValue}
      valueText={`+${value.toFixed(1)} m`}
      description="2020년 대비 전 지구 평균 해수면"
    />
  )
}

const meta = { title: 'shared/RangeField', component: Demo } satisfies Meta<
  typeof Demo
>
export default meta
export const Default: StoryObj<typeof meta> = {}
