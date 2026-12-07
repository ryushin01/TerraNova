// 산불·가뭄 패널입니다. 두 재해가 같은 "지역"을 대상으로 하므로 한 탭에 함께 두었습니다(가뭄 중인 지역은 산불이 더 커짐).

import { useState } from 'react'
import { REGIONS } from '../../model/site/data'
import { EMPTY_TEXT, regionName, siteName, siteNote } from '../../model/text'
import { warming } from '../../model/world/engine'
import {
  SEVERITY_LABEL,
  SEVERITY_LABEL_EN,
  droughtEffects,
  isInDrought,
  wildfireArea,
} from '../../model/world/hazards'
import { useWorldSampled } from '../../model/world/sampled'
import { useT } from '../i18n'
import { decimalYearToDate, formatNumber } from '@/shared/lib'
import { Button, ChoiceGroup, SelectField, StatusMessage } from '@/shared/ui'

/** 가뭄 세기. ChoiceGroup의 값은 문자열이라 '1' | '2' | '3'으로 두고, 계산할 때 숫자로 바꿉니다 */
type Severity = '1' | '2' | '3'

/** 산불·가뭄 패널 */
export function HazardPanel() {
  const { t, pick, locale } = useT()
  const selectedSiteId = useWorldSampled((s) => s.selectedSiteId)
  const structures = useWorldSampled((s) => s.structures)
  const year = useWorldSampled((s) => s.year)
  const droughts = useWorldSampled((s) => s.droughts)
  // warming 함수를 선택자로 그대로 넘김: 상태에서 지금 기온 상승을 계산해 그 값이 바뀔 때만 다시 그립니다
  const warmingC = useWorldSampled(warming)
  const select = useWorldSampled((s) => s.select)
  const startWildfire = useWorldSampled((s) => s.startWildfire)
  const startDrought = useWorldSampled((s) => s.startDrought)

  const [regionId, setRegionId] = useState(REGIONS[0].id)
  const [severity, setSeverity] = useState<Severity>('2')
  // 산불과 가뭄의 결과 글을 따로 둡니다(각자 자기 버튼 아래에 보여 주려고)
  const [fireResult, setFireResult] = useState({
    message: EMPTY_TEXT,
    ok: true,
  })
  const [droughtResult, setDroughtResult] = useState({
    message: EMPTY_TEXT,
    ok: true,
  })

  // 지구에서 지역을 고르면 그 지역을, 아니면 패널에서 고른 지역을 씁니다
  const region =
    REGIONS.find((r) => r.id === selectedSiteId) ??
    REGIONS.find((r) => r.id === regionId) ??
    REGIONS[0]
  const name = siteName(region, locale)
  // 미리 보기: 가뭄 중인지, 산불이 나면 탈 면적, 가뭄의 영향, 지금 진행 중인 가뭄들
  const inDrought = isInDrought(region.id, droughts, year)
  const area = wildfireArea(region, warmingC, structures, year, inDrought)
  const level = Number(severity) as 1 | 2 | 3
  const effects = droughtEffects(region, level, structures, year, warmingC)
  const active = droughts.filter((d) => year < d.year + d.durationYears)
  const severityLabel = (s: 1 | 2 | 3) =>
    locale === 'en' ? SEVERITY_LABEL_EN[s] : SEVERITY_LABEL[s]

  return (
    <div className="grid gap-5">
      {/* 지역 선택 */}
      <SelectField
        label={t('hazard.region')}
        value={region.id}
        onChange={(id) => {
          setRegionId(id)
          select(id)
        }}
        options={REGIONS.map((r) => ({
          value: r.id,
          label: siteName(r, locale),
          group: regionName(r.region, locale),
        }))}
        description={t('hazard.regionNote', {
          note: siteNote(region, locale),
          pop: region.population,
        })}
      />

      {/* 산불 영역: 탈 면적 미리 보기와 산불 버튼 */}
      <section
        aria-labelledby="fire-title"
        className="grid gap-3 border-t border-line pt-4"
      >
        <h3 id="fire-title" className="label-caps">
          {t('hazard.fire')}
        </h3>
        <p className="text-sm leading-relaxed text-muted">
          {t('hazard.fireArea', { area: formatNumber(area, 0) })}
          {inDrought ? ` ${t('hazard.fireDrought')}` : ''}{' '}
          {t('hazard.fireHelp')}
        </p>
        <Button
          variant="danger"
          onClick={() => {
            setFireResult(startWildfire(region.id))
            select(region.id)
          }}
        >
          {t('hazard.fireTrigger', { name })}
        </Button>
        <StatusMessage
          message={pick(fireResult.message)}
          tone={fireResult.ok ? 'info' : 'error'}
        />
      </section>

      {/* 가뭄 영역: 세기 선택과 가뭄 버튼, 진행 중인 가뭄 목록 */}
      <section
        aria-labelledby="drought-title"
        className="grid gap-3 border-t border-line pt-4"
      >
        <h3 id="drought-title" className="label-caps">
          {t('hazard.drought')}
        </h3>
        <ChoiceGroup<Severity>
          legend={t('hazard.severity')}
          value={severity}
          onChange={setSeverity}
          columns={3}
          choices={(['1', '2', '3'] as const).map((s) => ({
            value: s,
            label: severityLabel(Number(s) as 1 | 2 | 3),
            hint: t('hazard.years', { n: Number(s) + 1 }),
          }))}
        />
        <p className="text-sm leading-relaxed text-muted">
          {t('hazard.droughtEffect', {
            people: effects.affectedMillions.toFixed(1),
            crop: Math.round(effects.cropLoss),
          })}
        </p>
        <Button
          variant="danger"
          disabled={inDrought}
          onClick={() => {
            setDroughtResult(startDrought(region.id, level))
            select(region.id)
          }}
        >
          {inDrought
            ? t('hazard.droughtActive', { name })
            : t('hazard.droughtTrigger', { name })}
        </Button>
        <StatusMessage
          message={pick(droughtResult.message)}
          tone={droughtResult.ok ? 'info' : 'error'}
        />
        {active.length ? (
          <ul className="grid gap-1 text-sm">
            {active.map((d) => (
              <li
                key={d.id}
                className="flex justify-between border-t border-line py-1.5"
              >
                <span>
                  {siteName(d.regionId, locale)} · {severityLabel(d.severity)}
                </span>
                <span className="text-warn">
                  {t('hazard.until', {
                    year: decimalYearToDate(
                      d.year + d.durationYears,
                    ).getUTCFullYear(),
                  })}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  )
}
