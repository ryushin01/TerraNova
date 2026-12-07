// StatusMessage의 스토리입니다. 스토리 = 컴포넌트를 앱 밖에서 따로 띄워 보는 한 장면(상태)입니다. Storybook에서 눈으로 확인하고, 같은 스토리가 자동 테스트(브라우저에서 그리기 + 접근성 검사 axe)와 시각 회귀의 대상이 됩니다.
// 파일의 모양(CSF): 기본 내보내기(meta)가 "어느 컴포넌트의 스토리인지"와 공통 설정을 정하고, 이름 붙여 내보낸 것 하나하나가 스토리입니다(여기서는 Info, Error).
// args: 그 스토리에서 컴포넌트에 넘길 props입니다.

import type { Meta, StoryObj } from '@storybook/react-vite'
import { StatusMessage } from './StatusMessage'

const meta = {
  title: 'shared/StatusMessage',
  component: StatusMessage,
} satisfies Meta<typeof StatusMessage>
export default meta
type Story = StoryObj<typeof meta>
export const Info: Story = {
  args: { message: '도쿄에 해안 방조제 건설을 시작했습니다.' },
}
export const Error: Story = {
  args: { message: '예산이 $200B 모자랍니다.', tone: 'error' },
}
