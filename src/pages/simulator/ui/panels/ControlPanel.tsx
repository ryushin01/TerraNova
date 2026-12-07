// 왼쪽 제어판입니다: 환경 요소·재해·구조물·오늘의 지구·위성·군사를 탭으로 나눠 담습니다.

import { useState } from 'react'
import { SeaLevelPanel } from './SeaLevelPanel'
import { EruptionPanel } from './EruptionPanel'
import { TsunamiPanel } from './TsunamiPanel'
import { BuildPanel } from './BuildPanel'
import { AsteroidPanel } from './AsteroidPanel'
import { HazardPanel } from './HazardPanel'
import { QuakePanel } from './QuakePanel'
import { SolarStormPanel } from './SolarStormPanel'
import { TodayPanel } from './TodayPanel'
import { MilitaryPanel } from './MilitaryPanel'
import { Tabs } from '@/shared/ui'
import { useT } from '../i18n'

/**
 * 탭 목록. content에는 그 탭의 패널 컴포넌트를 넣습니다. 컴포넌트 밖(모듈 최상위)에 둬서 그릴 때마다 새로 만들지 않습니다.
 * label의 `as const`: 문구 키가 그냥 string이 아니라 정확한 키 이름으로 추론되어 t()에 넘길 수 있게 합니다
 */
const ITEMS = [
  { id: 'sea', label: 'tabs.sea' as const, content: <SeaLevelPanel /> },
  { id: 'volcano', label: 'tabs.volcano' as const, content: <EruptionPanel /> },
  { id: 'tsunami', label: 'tabs.tsunami' as const, content: <TsunamiPanel /> },
  { id: 'quake', label: 'tabs.quake' as const, content: <QuakePanel /> },
  {
    id: 'asteroid',
    label: 'tabs.asteroid' as const,
    content: <AsteroidPanel />,
  },
  { id: 'solar', label: 'tabs.solar' as const, content: <SolarStormPanel /> },
  { id: 'hazard', label: 'tabs.hazard' as const, content: <HazardPanel /> },
  { id: 'build', label: 'tabs.build' as const, content: <BuildPanel /> },
  { id: 'today', label: 'tabs.today' as const, content: <TodayPanel /> },
  {
    id: 'military',
    label: 'tabs.military' as const,
    content: <MilitaryPanel />,
  },
]

/** 탭 제어판. 선택된 탭은 이 컴포넌트의 상태로 들고(useState), 탭 이름은 지금 언어로 바꿔 Tabs에 넘깁니다 */
export function ControlPanel() {
  const [tab, setTab] = useState('sea')
  const { t } = useT()
  const items = ITEMS.map((item) => ({ ...item, label: t(item.label) }))
  return (
    <Tabs label={t('tabs.label')} items={items} value={tab} onChange={setTab} />
  )
}
