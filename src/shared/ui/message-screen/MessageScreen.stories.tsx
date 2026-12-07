// MessageScreen의 스토리입니다. 스토리 = 컴포넌트를 앱 밖에서 따로 띄워 보는 한 장면(상태)입니다. Storybook에서 눈으로 확인하고, 같은 스토리가 자동 테스트(브라우저에서 그리기 + 접근성 검사 axe)와 시각 회귀의 대상이 됩니다.
// 파일의 모양(CSF): 기본 내보내기(meta)가 "어느 컴포넌트의 스토리인지"와 공통 설정을 정하고, 이름 붙여 내보낸 것 하나하나가 스토리입니다(여기서는 NotFound, Error).
// args: 그 스토리에서 컴포넌트에 넘길 props입니다.
// parameters: 스토리의 부가 설정입니다(배치, 무대 설정, 접근성 검사 옵션 등).

import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button, buttonClasses, ButtonIndicator } from '../button/Button'
import { MessageScreen } from './MessageScreen'

const meta = {
  title: 'shared/MessageScreen',
  component: MessageScreen,
  parameters: { layout: 'fullscreen' },
  args: {
    label: '404',
    title: '페이지를 찾을 수 없습니다',
    description:
      '주소가 바뀌었거나 없는 페이지입니다. 처음 화면에서 지구를 다시 살펴보세요.',
    tagline: '지구 환경·재해 대응 시뮬레이터',
    children: (
      <a href="#home" className={buttonClasses({ variant: 'primary' })}>
        <ButtonIndicator variant="primary" />
        처음 화면으로
      </a>
    ),
  },
} satisfies Meta<typeof MessageScreen>

export default meta
type Story = StoryObj<typeof meta>

export const NotFound: Story = {}

export const Error: Story = {
  args: {
    label: 'Error',
    title: '문제가 생겼습니다',
    description:
      '화면을 그리다가 오류가 났습니다. 다시 시도하거나 처음 화면으로 돌아가세요.',
    children: (
      <>
        <Button variant="primary">다시 시도</Button>
        <a href="#home" className={buttonClasses()}>
          <ButtonIndicator />
          처음 화면으로
        </a>
      </>
    ),
  },
}
