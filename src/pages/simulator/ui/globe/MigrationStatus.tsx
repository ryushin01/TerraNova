// 지구 아래의 인구 이동 요약 한 줄입니다(예: "인구 이동 · 해수면 이주 약 3.2백만 명 · 재해 피난 약 0.4백만 명").
// 3D로만 보이는 정보를 글로도 제공해, 화면을 보지 못하는 사용자도 같은 내용을 알 수 있게 합니다.

import { formatNumber } from '@/shared/lib'
import { useT } from '../i18n'
import { useMigrationFlows } from '../useMigrationFlows'

/** 인구 이동 요약. 흐름이 없으면 아무것도 그리지 않습니다 */
export function MigrationStatus() {
  const { t } = useT()
  const flows = useMigrationFlows()
  if (!flows.length) return null
  // 종류별 인구 합계를 구하는 안쪽 함수
  const total = (kind: 'sea' | 'disaster') =>
    flows.filter((f) => f.kind === kind).reduce((sum, f) => sum + f.millions, 0)
  const sea = total('sea')
  const disaster = total('disaster')
  // 0보다 큰 항목만 글로 만들고, false가 된 항목은 filter(Boolean)으로 걸러 냅니다(`조건 && 값`은 조건이 거짓이면 false가 됨)
  const parts = [
    sea > 0 && t('migration.sea', { n: formatNumber(sea, 1) }),
    disaster > 0 && t('migration.disaster', { n: formatNumber(disaster, 1) }),
  ].filter(Boolean)
  return (
    <p className="rounded-xs border border-line bg-panel px-3 py-2 text-xs text-ice">
      {[t('migration.heading'), ...parts].join(' · ')}
    </p>
  )
}
