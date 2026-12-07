// GlobeScene의 스토리입니다. 스토리 = 컴포넌트를 앱 밖에서 따로 띄워 보는 한 장면(상태)입니다. Storybook에서 눈으로 확인하고, 같은 스토리가 자동 테스트(브라우저에서 그리기 + 접근성 검사 axe)와 시각 회귀의 대상이 됩니다.
// 파일의 모양(CSF): 기본 내보내기(meta)가 "어느 컴포넌트의 스토리인지"와 공통 설정을 정하고, 이름 붙여 내보낸 것 하나하나가 스토리입니다(여기서는 Default, Disasters, Plain).
// args: 그 스토리에서 컴포넌트에 넘길 props입니다.
// decorators: 스토리를 감싸는 겉 틀입니다(여백, 배경, 필요한 상태 준비).
// play: 스토리를 그린 뒤 자동으로 실행하는 동작과 확인입니다. 스토리 테스트(pnpm test:storybook)가 이것을 실제 브라우저에서 돌려, 단위 테스트(jsdom)로는 볼 수 없는 것(실제 WebGL, 실제 배치)을 검사합니다.
// 상태 저장소를 쓰는 컴포넌트라, 스토리마다 원하는 세계 상태를 먼저 만들어 둡니다.

import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import { useWorld } from '../../model/world/store'
import { GlobeScene } from './GlobeScene'
import { PlanetStage } from './StoryStage'

const meta = {
  title: 'pages/simulator/GlobeScene',
  component: GlobeScene,
  decorators: [
    (Story) => (
      <PlanetStage controls={false} distance={3.7}>
        <Story />
      </PlanetStage>
    ),
  ],
  args: {
    apiRef: { current: null },
    autoRotate: true,
    showClouds: true,
    showMarkers: true,
    showTraffic: true,
    reducedMotion: false,
  },
  beforeEach: () => {
    useWorld.setState(useWorld.getInitialState(), true)
  },
  // 별, 지구, 마커, 구조물을 함께 그려도 셰이더 오류 없이 지구가 보이는지 확인
  play: async ({ canvasElement }) => {
    const stage = canvasElement.querySelector('[data-planet-ready]')
    await waitFor(
      () => expect(stage).toHaveAttribute('data-planet-ready', 'true'),
      { timeout: 30_000 },
    )
    await expect(stage).toHaveAttribute('data-shader-errors', '0')
  },
} satisfies Meta<typeof GlobeScene>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** 방파제를 짓고 재해를 일으킨 뒤: 분출 기둥, 쓰나미 파면, 산불, 고른 화산으로 카메라 이동 */
export const Disasters: Story = {
  args: { autoRotate: false },
  beforeEach: () => {
    const world = useWorld.getState()
    world.build('sea-wall', 'tokyo', { instant: true })
    world.triggerTsunami('japan-trench', 9)
    world.startWildfire('korea')
    world.triggerEruption('sakurajima', 5)
    world.select('sakurajima')
  },
}

/** 구름·지점·항공·선박 표시를 끈 모습 */
export const Plain: Story = {
  args: {
    showClouds: false,
    showMarkers: false,
    showTraffic: false,
    autoRotate: false,
  },
}
