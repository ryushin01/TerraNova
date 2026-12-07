// SiteMarkers의 스토리입니다. 스토리 = 컴포넌트를 앱 밖에서 따로 띄워 보는 한 장면(상태)입니다. Storybook에서 눈으로 확인하고, 같은 스토리가 자동 테스트(브라우저에서 그리기 + 접근성 검사 axe)와 시각 회귀의 대상이 됩니다.
// 파일의 모양(CSF): 기본 내보내기(meta)가 "어느 컴포넌트의 스토리인지"와 공통 설정을 정하고, 이름 붙여 내보낸 것 하나하나가 스토리입니다(여기서는 Default, Selected, Tones).
// args: 그 스토리에서 컴포넌트에 넘길 props입니다.
// decorators: 스토리를 감싸는 겉 틀입니다(여백, 배경, 필요한 상태 준비).
// play: 스토리를 그린 뒤 자동으로 실행하는 동작과 확인입니다. 스토리 테스트(pnpm test:storybook)가 이것을 실제 브라우저에서 돌려, 단위 테스트(jsdom)로는 볼 수 없는 것(실제 WebGL, 실제 배치)을 검사합니다.

import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import { ALL_SITES } from '../../model/site/data'
import { SiteMarkers } from './SiteMarkers'
import { StoryStage } from './StoryStage'

const meta = {
  title: 'pages/simulator/SiteMarkers',
  component: SiteMarkers,
  decorators: [
    (Story) => (
      <StoryStage>
        <Story />
      </StoryStage>
    ),
  ],
  args: { sites: ALL_SITES, selectedId: null, onSelect: fn() },
} satisfies Meta<typeof SiteMarkers>
export default meta
type Story = StoryObj<typeof meta>

/** 지점 종류마다 모양이 다름 (도시 상자, 화산 원뿔, 해구 고리, 단층 막대 등) */
export const Default: Story = {}

/** 고른 지점은 크게 보이고 이름표가 붙음 */
export const Selected: Story = {
  args: { selectedId: 'baekdu' },
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByText('백두산', {}, { timeout: 10_000 }),
    ).toBeInTheDocument()
  },
}

/** 도시 상태: 안전, 위험, 보호, 침수 */
export const Tones: Story = {
  args: {
    tones: {
      'seoul-incheon': 'safe',
      busan: 'warn',
      tokyo: 'protected',
      osaka: 'danger',
      shanghai: 'danger',
      sakurajima: 'danger',
    },
  },
}
