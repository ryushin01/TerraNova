// MilitaryPanel의 스토리입니다. 스토리 = 컴포넌트를 앱 밖에서 따로 띄워 보는 한 장면(상태)입니다. Storybook에서 눈으로 확인하고, 같은 스토리가 자동 테스트(브라우저에서 그리기 + 접근성 검사 axe)와 시각 회귀의 대상이 됩니다.
// 파일의 모양(CSF): 기본 내보내기(meta)가 "어느 컴포넌트의 스토리인지"와 공통 설정을 정하고, 이름 붙여 내보낸 것 하나하나가 스토리입니다(여기서는 Default, CarrierStrikeGroup).
// decorators: 스토리를 감싸는 겉 틀입니다(여백, 배경, 필요한 상태 준비).
// play: 스토리를 그린 뒤 자동으로 실행하는 동작과 확인입니다. 스토리 테스트(pnpm test:storybook)가 이것을 실제 브라우저에서 돌려, 단위 테스트(jsdom)로는 볼 수 없는 것(실제 WebGL, 실제 배치)을 검사합니다.
// 상태 저장소를 쓰는 컴포넌트라, 스토리마다 원하는 세계 상태를 먼저 만들어 둡니다.

import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'
import { useMilitary } from '../../model/military/store'
import { MilitaryPanel } from './MilitaryPanel'

const meta = {
  title: 'pages/simulator/MilitaryPanel',
  component: MilitaryPanel,
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
  beforeEach: () => {
    useMilitary.setState({ enabled: true, selectedId: null })
  },
} satisfies Meta<typeof MilitaryPanel>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** 항모 타격단을 고른 모습 */
export const CarrierStrikeGroup: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.selectOptions(canvas.getByRole('combobox'), 'fleet-csg')
    await expect(
      canvas.getByRole('region', { name: '항모 타격단' }),
    ).toBeVisible()
  },
}
