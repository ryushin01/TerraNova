// Plumes의 스토리입니다. 스토리 = 컴포넌트를 앱 밖에서 따로 띄워 보는 한 장면(상태)입니다. Storybook에서 눈으로 확인하고, 같은 스토리가 자동 테스트(브라우저에서 그리기 + 접근성 검사 axe)와 시각 회귀의 대상이 됩니다.
// 파일의 모양(CSF): 기본 내보내기(meta)가 "어느 컴포넌트의 스토리인지"와 공통 설정을 정하고, 이름 붙여 내보낸 것 하나하나가 스토리입니다(여기서는 Volcano, Impact, Quake, Animated).
// args: 그 스토리에서 컴포넌트에 넘길 props입니다.
// decorators: 스토리를 감싸는 겉 틀입니다(여백, 배경, 필요한 상태 준비).
// parameters: 스토리의 부가 설정입니다(배치, 무대 설정, 접근성 검사 옵션 등).

import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useFrame } from '@react-three/fiber'
import { kmToRadians, latLonToVector3 } from '@/shared/lib'
import type { LatLon } from '@/shared/lib'
import type { PlumeInput } from '../../model/planet'
import { getSite } from '../../model/site/data'
import { Plumes } from './Plumes'
import { StoryStage } from './StoryStage'
import type { StageOptions } from './StoryStage'

const plume = (
  kind: PlumeInput['kind'],
  at: LatLon,
  age: number,
  size: number,
): PlumeInput => ({
  id: kind,
  kind,
  center: latLonToVector3(at),
  age,
  size,
})

const VOLCANO = getSite('sakurajima') as LatLon
const IMPACT: LatLon = { lat: 30, lon: 141 }
const QUAKE = getSite('tokyo-direct') as LatLon

// 앱과 같은 크기 계산: 화산 (VEI - 2) / 6, 지진 강한 흔들림 반경(라디안)
const volcano = (age: number) => plume('volcano', VOLCANO, age, 5 / 6)
const impact = (age: number) => plume('impact', IMPACT, age, 0.7)
const quake = (age: number) => plume('quake', QUAKE, age, kmToRadians(120))

const meta = {
  title: 'pages/simulator/Plumes',
  component: Plumes,
  // 분출 지점을 비스듬히 내려다봄
  decorators: [
    (Story, { parameters }) => (
      <StoryStage {...(parameters.stage as StageOptions)}>
        <Story />
      </StoryStage>
    ),
  ],
  args: { plumes: [] },
} satisfies Meta<typeof Plumes>
export default meta
type Story = StoryObj<typeof meta>

const stage = (options: StageOptions) => ({ stage: options })

/** 분출 6초 뒤: 기둥과 화산재 구름 */
export const Volcano: Story = {
  args: { plumes: [volcano(6)] },
  parameters: stage({ focus: VOLCANO, range: 0.35 }),
}

/** 충돌 3초 뒤: 불덩이, 솟는 연기, 퍼지는 충격파 고리 (처음 1.5초는 섬광) */
export const Impact: Story = {
  args: { plumes: [impact(3)] },
  parameters: stage({ focus: IMPACT, range: 1 }),
}

/** 진앙에서 퍼지는 지진파 고리와 강한 흔들림 범위 */
export const Quake: Story = {
  args: { plumes: [quake(2.5)] },
  parameters: stage({ focus: QUAKE, range: 0.9 }),
}

const LOOP_SECONDS = 24

/** 시간에 따라 자라고 사라지는 모습을 되풀이 */
function Looping() {
  const [age, setAge] = useState(0)
  useFrame(({ clock }) => setAge(clock.getElapsedTime() % LOOP_SECONDS))
  return <Plumes plumes={[volcano(age), impact(age), quake(age % 12)]} />
}

export const Animated: Story = {
  render: () => <Looping />,
  parameters: stage({ focus: { lat: 32.5, lon: 136 }, range: 0.9 }),
}
