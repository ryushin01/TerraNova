// 지진 패널입니다: 단층과 규모를 골라 지진을 일으키고, 흔들림 범위 안 도시의 피해를 보여 줍니다.

import { useState } from 'react'
import { FAULTS } from '../../model/site/data'
import {
  EMPTY_TEXT,
  nameList,
  regionName,
  siteName,
  siteNote,
} from '../../model/text'
import {
  quakeImpacts,
  quakeSevereRadiusKm,
  quakeStrongRadiusKm,
} from '../../model/world/hazards'
import { useWorldSampled } from '../../model/world/sampled'
import { useT } from '../i18n'
import { Button, RangeField, SelectField, StatusMessage } from '@/shared/ui'
import { formatNumber } from '@/shared/lib'

/** 피해 정도별 글자색 */
const OUTCOME_STYLE = {
  severe: 'text-danger',
  moderate: 'text-warn',
  reduced: 'text-accent',
} as const

/** 지진 패널 */
export function QuakePanel() {
  const { t, pick, locale } = useT()
  const selectedSiteId = useWorldSampled((s) => s.selectedSiteId)
  const structures = useWorldSampled((s) => s.structures)
  const year = useWorldSampled((s) => s.year)
  const quakes = useWorldSampled((s) => s.quakes)
  const select = useWorldSampled((s) => s.select)
  const triggerQuake = useWorldSampled((s) => s.triggerQuake)

  const [faultId, setFaultId] = useState(FAULTS[0].id)
  const [magnitude, setMagnitude] = useState(7)
  const [result, setResult] = useState({ message: EMPTY_TEXT, ok: true })

  // 지구에서 단층을 고르면 패널의 선택이 따라갑니다
  const fault =
    FAULTS.find((f) => f.id === selectedSiteId) ??
    FAULTS.find((f) => f.id === faultId) ??
    FAULTS[0]
  // 미리 보기: 지금 설정으로 지진이 나면 피해를 입을 도시(내진 보강 반영)
  const preview = quakeImpacts(fault, magnitude, structures, year)
  const latest = quakes.at(-1)

  return (
    <div className="grid gap-5">
      {/* 단층 선택 */}
      <SelectField
        label={t('quake.fault')}
        value={fault.id}
        onChange={(id) => {
          setFaultId(id)
          select(id)
        }}
        options={FAULTS.map((f) => ({
          value: f.id,
          label: siteName(f, locale),
          group: regionName(f.region, locale),
        }))}
        description={t('quake.note', {
          note: siteNote(fault, locale),
          m: fault.historicMagnitude,
        })}
      />
      {/* 규모 슬라이더 */}
      <RangeField
        label={t('quake.magnitude')}
        min={5.5}
        max={8.5}
        step={0.1}
        value={magnitude}
        onChange={setMagnitude}
        valueText={t('common.magnitude', { m: magnitude.toFixed(1) })}
        description={t('quake.help')}
      />
      <div className="rounded-xs border border-line p-3 text-sm leading-relaxed">
        <p>
          {t('quake.severeRadius')}{' '}
          <strong className="display-num">
            {formatNumber(quakeSevereRadiusKm(magnitude), 0)}km
          </strong>{' '}
          · {t('quake.strongRadius')}{' '}
          <strong className="display-num">
            {formatNumber(quakeStrongRadiusKm(magnitude), 0)}km
          </strong>
        </p>
        <p className="text-muted">
          {preview.length
            ? t('common.affectedCities', {
                list: nameList(
                  preview.map((i) => i.cityId),
                  locale,
                ),
              })
            : t('quake.noCities')}
        </p>
      </div>
      {/* 지진을 일으키는 버튼 */}
      <Button
        variant="danger"
        onClick={() => {
          setResult(triggerQuake(fault.id, magnitude))
          select(fault.id)
        }}
      >
        {t('quake.trigger', { name: siteName(fault, locale) })}
      </Button>
      <StatusMessage
        message={pick(result.message)}
        tone={result.ok ? 'info' : 'error'}
      />
      {latest?.impacts.length ? (
        // 가장 최근 지진의 도시별 피해 목록
        <section aria-labelledby="quake-impacts" className="grid gap-2">
          <h3 id="quake-impacts" className="label-caps">
            {t('quake.latest')}
          </h3>
          <ul className="grid gap-1 text-sm">
            {latest.impacts.map((impact) => (
              <li
                key={impact.cityId}
                className="flex justify-between gap-2 border-t border-line py-1.5"
              >
                <span>
                  {siteName(impact.cityId, locale)}{' '}
                  <span className="text-xs text-muted">
                    {t('quake.distance', {
                      km: formatNumber(impact.distanceKm, 0),
                    })}
                  </span>
                </span>
                <span
                  className={`font-semibold ${OUTCOME_STYLE[impact.outcome]}`}
                >
                  {t(`quake.outcome.${impact.outcome}`)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
