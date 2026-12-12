// Planet의 스토리입니다. 스토리 = 컴포넌트를 앱 밖에서 따로 띄워 보는 한 장면(상태)입니다. Storybook에서 눈으로 확인하고, 같은 스토리가 자동 테스트(브라우저에서 그리기 + 접근성 검사 axe)와 시각 회귀의 대상이 됩니다.
// 파일의 모양(CSF): 기본 내보내기(meta)가 "어느 컴포넌트의 스토리인지"와 공통 설정을 정하고, 이름 붙여 내보낸 것 하나하나가 스토리입니다(여기서는 Day, Night, Flooded, Hazards).
// args: 그 스토리에서 컴포넌트에 넘길 props입니다.
// decorators: 스토리를 감싸는 겉 틀입니다(여백, 배경, 필요한 상태 준비).
// play: 스토리를 그린 뒤 자동으로 실행하는 동작과 확인입니다. 스토리 테스트(pnpm test:storybook)가 이것을 실제 브라우저에서 돌려, 단위 테스트(jsdom)로는 볼 수 없는 것(실제 WebGL, 실제 배치)을 검사합니다.

import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import { kmToRadians, latLonToVector3 } from '@/shared/lib'
import type { LatLon } from '@/shared/lib'
import type { PlanetFrame } from '../../model/planet'
import { getSite } from '../../model/site/data'
import { Planet } from './Planet'
import { PlanetStage } from './StoryStage'

const at = (id: string) => latLonToVector3(getSite(id) as LatLon)

/** 시간이 흘러도 바뀌지 않는 셰이더 입력 (기본: 동아시아의 낮) */
const frame = (patch: Partial<PlanetFrame> = {}): PlanetFrame => ({
  sun: latLonToVector3({ lat: 12, lon: 150 }),
  seaLevel: 0,
  seaIceLatN: 75,
  seaIceLatS: -65,
  snowLatN: 60,
  snowLatS: -55,
  snowAltitude: 4500,
  aridity: 0,
  cloudCover: 0.55,
  cloudOffset: 0,
  waves: [],
  ashes: [],
  storms: [],
  plumes: [],
  fires: [],
  droughts: [],
  aurora: { strength: 0, lat: 90 },
  ...patch,
})

const meta = {
  title: 'pages/simulator/Planet',
  component: Planet,
  decorators: [
    (Story) => (
      <PlanetStage>
        <Story />
      </PlanetStage>
    ),
  ],
  args: { readFrame: () => frame(), showClouds: true },
  // 실제 WebGL에서 셰이더가 오류 없이 컴파일되고 지구가 보이게 되는지 확인
  play: async ({ canvasElement }) => {
    const stage = canvasElement.querySelector('[data-planet-ready]')
    await waitFor(
      () => expect(stage).toHaveAttribute('data-planet-ready', 'true'),
      { timeout: 30_000 },
    )
    await expect(stage).toHaveAttribute('data-shader-errors', '0')
  },
} satisfies Meta<typeof Planet>
export default meta
type Story = StoryObj<typeof meta>

export const Day: Story = {}

/** 밤 쪽에는 도시 불빛이 보임 */
export const Night: Story = {
  args: {
    readFrame: () => frame({ sun: latLonToVector3({ lat: -15, lon: -70 }) }),
  },
}

/** 해 질 녘: 낮밤 경계가 동아시아를 지나 산맥의 음영(지형 음영)과 구름 그림자, 경계의 노을빛이 잘 보임 */
export const Dusk: Story = {
  args: {
    readFrame: () => frame({ sun: latLonToVector3({ lat: 10, lon: 62 }) }),
  },
}

/** 해수면 +25 m, 더워진 기후 (해빙·눈 줄고 땅이 마름), 구름 끔 */
export const Flooded: Story = {
  args: {
    showClouds: false,
    readFrame: () =>
      frame({
        seaLevel: 25,
        seaIceLatN: 84,
        seaIceLatS: -72,
        snowLatN: 70,
        snowLatS: -63,
        snowAltitude: 5500,
        aridity: 0.5,
      }),
  },
}

/** 쓰나미 파면, 화산재, 태풍, 산불, 가뭄 */
export const Hazards: Story = {
  args: {
    readFrame: () =>
      frame({
        waves: [
          {
            center: at('japan-trench'),
            radius: kmToRadians(900),
            strength: 0.9,
          },
        ],
        ashes: [
          { center: at('sakurajima'), radius: kmToRadians(400), amount: 0.85 },
        ],
        storms: [
          {
            center: latLonToVector3({ lat: 21, lon: 132 }),
            radius: kmToRadians(520),
            strength: 0.95,
            hemisphere: 1,
          },
        ],
        fires: [
          {
            center: at('korea'),
            radius: kmToRadians(160),
            intensity: 0.9,
            scar: 0.6,
          },
        ],
        droughts: [
          { center: at('china-north'), radius: kmToRadians(600), amount: 0.8 },
        ],
      }),
  },
}
