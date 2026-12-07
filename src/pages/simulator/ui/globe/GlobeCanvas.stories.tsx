// GlobeCanvas의 스토리입니다. 스토리 = 컴포넌트를 앱 밖에서 따로 띄워 보는 한 장면(상태)입니다. Storybook에서 눈으로 확인하고, 같은 스토리가 자동 테스트(브라우저에서 그리기 + 접근성 검사 axe)와 시각 회귀의 대상이 됩니다.
// 파일의 모양(CSF): 기본 내보내기(meta)가 "어느 컴포넌트의 스토리인지"와 공통 설정을 정하고, 이름 붙여 내보낸 것 하나하나가 스토리입니다(여기서는 Default, Poster).
// args: 그 스토리에서 컴포넌트에 넘길 props입니다.
// play: 스토리를 그린 뒤 자동으로 실행하는 동작과 확인입니다. 스토리 테스트(pnpm test:storybook)가 이것을 실제 브라우저에서 돌려, 단위 테스트(jsdom)로는 볼 수 없는 것(실제 WebGL, 실제 배치)을 검사합니다.
// 상태 저장소를 쓰는 컴포넌트라, 스토리마다 원하는 세계 상태를 먼저 만들어 둡니다.

import { useRef, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import type { CameraApi } from '../../model/camera'
import { useWorld } from '../../model/world/store'
import { GlobeCanvas } from './GlobeCanvas'

/** 처음 상태의 지구를 정사각형 캔버스에 그리고, 지구가 보이면 data-globe-ready를 켬 */
function Frame({ size, stars }: { size: number; stars: boolean }) {
  const apiRef = useRef<CameraApi | null>(null)
  const [ready, setReady] = useState(false)
  return (
    <div style={{ width: size, height: size }} data-globe-ready={ready}>
      <GlobeCanvas
        apiRef={apiRef}
        autoRotate={false}
        showClouds
        showMarkers
        // 정지 이미지에는 항공·선박을 넣지 않음 (위치가 매번 달라서)
        showTraffic={false}
        showMigration={false}
        reducedMotion
        showStars={stars}
        onReady={() => setReady(true)}
      />
    </div>
  )
}

const meta = {
  title: 'pages/simulator/GlobeCanvas',
  component: Frame,
  args: { size: 480, stars: true },
  beforeEach: () => {
    useWorld.setState(useWorld.getInitialState(), true)
  },
} satisfies Meta<typeof Frame>
export default meta
type Story = StoryObj<typeof meta>

/** 지구본 화면이 처음 불러오는 3D 장면 */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const frame = canvasElement.querySelector('[data-globe-ready]')
    await waitFor(
      () => expect(frame).toHaveAttribute('data-globe-ready', 'true'),
      { timeout: 30_000 },
    )
  },
}

/**
 * 정지 이미지 촬영용 (pnpm poster): 별 없이 1200px.
 * 3D가 뜨기 전에 보여 주는 이미지와 첫 3D 화면이 같아지도록, 처음 상태·카메라를 그대로 씀
 */
export const Poster: Story = {
  args: { size: 1200, stars: false },
  tags: ['!test'],
}
