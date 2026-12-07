// SeaLevelPanel의 스토리입니다. 스토리 = 컴포넌트를 앱 밖에서 따로 띄워 보는 한 장면(상태)입니다. Storybook에서 눈으로 확인하고, 같은 스토리가 자동 테스트(브라우저에서 그리기 + 접근성 검사 axe)와 시각 회귀의 대상이 됩니다.
// 파일의 모양(CSF): 기본 내보내기(meta)가 "어느 컴포넌트의 스토리인지"와 공통 설정을 정하고, 이름 붙여 내보낸 것 하나하나가 스토리입니다(Default, 시나리오 비교를 펼친 ScenarioCompareOpen).

import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'
import { useWorld } from '../../model/world/store'
import { SeaLevelPanel } from './SeaLevelPanel'

const meta = {
  title: 'pages/simulator/SeaLevelPanel',
  component: SeaLevelPanel,
  beforeEach: () => {
    useWorld.getState().reset()
  },
} satisfies Meta<typeof SeaLevelPanel>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** 2100년 시나리오 비교를 펼친 모습. 실제 제어판 너비(max-w-sm)에서 표가 넘치지 않는지 봅니다 */
export const ScenarioCompareOpen: Story = {
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByText('2100년 시나리오 비교'))
    await expect(
      canvas.getByRole('table', { name: /시나리오별 2100년/ }),
    ).toBeVisible()
  },
}
