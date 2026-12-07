// "지점으로 이동" 선택 상자입니다.

import { ALL_SITES } from '../../model/site/data'
import { siteName } from '../../model/text'
import { useWorldSampled } from '../../model/world/sampled'
import { useT } from '../i18n'
import { SelectField } from '@/shared/ui'

/**
 * 지점을 골라 카메라를 그곳으로 돌립니다. 3D 지구를 마우스로 누를 수 없는 사용자(키보드, 화면 낭독기)를 위한 같은 기능의 다른 길입니다.
 * 접근성 원칙: 포인터로만 할 수 있는 기능을 두지 않습니다
 */
export function SiteFinder() {
  const { t, locale } = useT()
  const selectedSiteId = useWorldSampled((s) => s.selectedSiteId)
  const select = useWorldSampled((s) => s.select)
  return (
    <SelectField
      label={t('finder.label')}
      value={selectedSiteId ?? ''}
      onChange={(id) => select(id || null)}
      options={[
        { value: '', label: t('finder.none') },
        ...ALL_SITES.map((site) => ({
          value: site.id,
          label: siteName(site, locale),
          group: t(`kind.${site.kind}`),
        })),
      ]}
    />
  )
}
