// 왼쪽 제어판입니다: 환경 요소·재해·구조물·오늘의 지구·위성·군사를 탭으로 나눠 담습니다.

import { Suspense, lazy, useState } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { SeaLevelPanel } from './SeaLevelPanel'
import { Tabs } from '@/shared/ui'
import { useT } from '../i18n'

/**
 * 처음 보이는 해수면 탭 말고는 패널 코드를 따로 받습니다(lazy, 코드 분할).
 * 가려진 탭은 <Activity mode="hidden">이라 사전 렌더링 HTML에 들어가지 않으므로, 첫 화면이 받을 까닭이 없습니다.
 * 하이드레이션이 끝나면 React가 가려진 탭을 낮은 우선순위로 미리 그리면서 이 파일들을 받아 두므로,
 * 탭을 누를 때는 대개 이미 받아져 있습니다. 서비스 워커가 설치 때 assets/의 모든 코드를 받아 두어 오프라인에서도 같습니다.
 * import()는 모듈 전체를 주므로 then으로 그 패널 하나를 default로 꺼내 줍니다(lazy는 default 내보내기를 기대함)
 */
function panel<TModule>(
  load: () => Promise<TModule>,
  pick: (module: TModule) => ComponentType,
): ReactNode {
  const Lazy = lazy(() => load().then((module) => ({ default: pick(module) })))
  // Suspense는 패널마다 둡니다. 바깥에 하나만 두면 패널 하나를 받는 동안 탭 줄까지 통째로 안내 글로 바뀝니다
  return (
    <Suspense fallback={<PanelLoading />}>
      <Lazy />
    </Suspense>
  )
}

/** 아직 받지 못한 패널을 고르면 받는 동안 보이는 짧은 안내(대개 미리 받아져 있어 보이지 않음) */
function PanelLoading() {
  const { t } = useT()
  return (
    <p role="status" className="text-sm text-muted">
      {t('tabs.loading')}
    </p>
  )
}

const EruptionPanel = panel(
  () => import('./EruptionPanel'),
  (m) => m.EruptionPanel,
)
const TsunamiPanel = panel(
  () => import('./TsunamiPanel'),
  (m) => m.TsunamiPanel,
)
const QuakePanel = panel(
  () => import('./QuakePanel'),
  (m) => m.QuakePanel,
)
const AsteroidPanel = panel(
  () => import('./AsteroidPanel'),
  (m) => m.AsteroidPanel,
)
const SolarStormPanel = panel(
  () => import('./SolarStormPanel'),
  (m) => m.SolarStormPanel,
)
const HazardPanel = panel(
  () => import('./HazardPanel'),
  (m) => m.HazardPanel,
)
const BuildPanel = panel(
  () => import('./BuildPanel'),
  (m) => m.BuildPanel,
)
const TodayPanel = panel(
  () => import('./TodayPanel'),
  (m) => m.TodayPanel,
)
const MilitaryPanel = panel(
  () => import('./MilitaryPanel'),
  (m) => m.MilitaryPanel,
)

/**
 * 탭 목록. content에는 그 탭의 패널 컴포넌트를 넣습니다. 컴포넌트 밖(모듈 최상위)에 둬서 그릴 때마다 새로 만들지 않습니다.
 * label의 `as const`: 문구 키가 그냥 string이 아니라 정확한 키 이름으로 추론되어 t()에 넘길 수 있게 합니다
 */
const ITEMS = [
  { id: 'sea', label: 'tabs.sea' as const, content: <SeaLevelPanel /> },
  { id: 'volcano', label: 'tabs.volcano' as const, content: EruptionPanel },
  { id: 'tsunami', label: 'tabs.tsunami' as const, content: TsunamiPanel },
  { id: 'quake', label: 'tabs.quake' as const, content: QuakePanel },
  {
    id: 'asteroid',
    label: 'tabs.asteroid' as const,
    content: AsteroidPanel,
  },
  { id: 'solar', label: 'tabs.solar' as const, content: SolarStormPanel },
  { id: 'hazard', label: 'tabs.hazard' as const, content: HazardPanel },
  { id: 'build', label: 'tabs.build' as const, content: BuildPanel },
  { id: 'today', label: 'tabs.today' as const, content: TodayPanel },
  {
    id: 'military',
    label: 'tabs.military' as const,
    content: MilitaryPanel,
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
