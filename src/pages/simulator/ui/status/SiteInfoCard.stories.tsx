// SiteInfoCard의 스토리입니다. 스토리 = 컴포넌트를 앱 밖에서 따로 띄워 보는 한 장면(상태)입니다. Storybook에서 눈으로 확인하고, 같은 스토리가 자동 테스트(브라우저에서 그리기 + 접근성 검사 axe)와 시각 회귀의 대상이 됩니다.
// 파일의 모양(CSF): 기본 내보내기(meta)가 "어느 컴포넌트의 스토리인지"와 공통 설정을 정하고, 이름 붙여 내보낸 것 하나하나가 스토리입니다(여기서는 Default).
// decorators: 스토리를 감싸는 겉 틀입니다(여백, 배경, 필요한 상태 준비).
// 상태 저장소를 쓰는 컴포넌트라, 스토리마다 원하는 세계 상태를 먼저 만들어 둡니다.

import type { Meta, StoryObj } from '@storybook/react-vite'
import { useWorld } from '../../model/world/store'
import { SiteInfoCard } from './SiteInfoCard'

const meta = {
  title: 'pages/simulator/SiteInfoCard',
  component: SiteInfoCard,
  decorators: [
    (Story) => {
      useWorld.setState({ selectedSiteId: 'tokyo' })
      return (
        <div className="max-w-sm">
          <Story />
        </div>
      )
    },
  ],
} satisfies Meta<typeof SiteInfoCard>
export default meta
export const Default: StoryObj<typeof meta> = {}
