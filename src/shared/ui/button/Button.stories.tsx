// Button의 스토리입니다. 스토리 = 컴포넌트를 앱 밖에서 따로 띄워 보는 한 장면(상태)입니다. Storybook에서 눈으로 확인하고, 같은 스토리가 자동 테스트(브라우저에서 그리기 + 접근성 검사 axe)와 시각 회귀의 대상이 됩니다.
// 파일의 모양(CSF): 기본 내보내기(meta)가 "어느 컴포넌트의 스토리인지"와 공통 설정을 정하고, 이름 붙여 내보낸 것 하나하나가 스토리입니다(여기서는 Primary, Ghost, Danger, Disabled).
// args: 그 스토리에서 컴포넌트에 넘길 props입니다.

import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from './Button'

const meta = {
  title: 'shared/Button',
  component: Button,
  args: { children: '건설하기' },
} satisfies Meta<typeof Button>

export default meta
type Story = StoryObj<typeof meta>

export const Primary: Story = { args: { variant: 'primary' } }
export const Ghost: Story = { args: { variant: 'ghost', children: '초기화' } }
export const Danger: Story = {
  args: { variant: 'danger', children: '분화 시키기' },
}
export const Disabled: Story = {
  args: { variant: 'primary', disabled: true, children: '예산 부족' },
}
