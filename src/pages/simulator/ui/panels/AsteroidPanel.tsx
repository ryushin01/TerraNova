// 소행성 패널입니다: 떨어질 곳과 크기를 고르고, 충돌 에너지와 기후 영향을 미리 본 뒤, 떨어뜨립니다.

import { useState } from 'react'
import { CITIES, OCEANS, REGIONS } from '../../model/site/data'
import { EMPTY_TEXT, regionName, siteName } from '../../model/text'
import {
  blastRadiusKm,
  deflectedDiameter,
  impactEnergyMt,
  impactPeakCooling,
  thermalRadiusKm,
} from '../../model/world/hazards'
import { formatDiameter, formatEnergy } from '../../model/world/store'
import { useWorldSampled } from '../../model/world/sampled'
import { useT } from '../i18n'
import { Button, RangeField, SelectField, StatusMessage } from '@/shared/ui'
import { formatNumber } from '@/shared/lib'

/** 고를 수 있는 지름(m). 50m(도시 한 곳을 위협) ~ 10km(공룡을 멸종시킨 크기) */
const SIZES = [50, 140, 340, 1000, 5000, 10000] as const

/** 소행성 패널 */
export function AsteroidPanel() {
  const { t, pick, locale } = useT()
  const selectedSiteId = useWorldSampled((s) => s.selectedSiteId)
  const structures = useWorldSampled((s) => s.structures)
  const year = useWorldSampled((s) => s.year)
  const select = useWorldSampled((s) => s.select)
  const triggerImpact = useWorldSampled((s) => s.triggerImpact)

  // 고른 곳, 크기의 순번(슬라이더는 0~5의 순번을 고르고 실제 지름은 SIZES에서 찾음), 마지막 결과
  const [targetId, setTargetId] = useState(OCEANS[0].id)
  const [sizeIndex, setSizeIndex] = useState(3)
  const [result, setResult] = useState({ message: EMPTY_TEXT, ok: true })

  const options = [
    ...OCEANS.map((o) => ({
      value: o.id,
      label: siteName(o, locale),
      group: t('kind.ocean'),
    })),
    ...REGIONS.map((r) => ({
      value: r.id,
      label: siteName(r, locale),
      group: t('kind.region'),
    })),
    ...CITIES.map((c) => ({
      value: c.id,
      label: siteName(c, locale),
      group: `${t('kind.city')} · ${regionName(c.region, locale)}`,
    })),
  ]
  // 지구에서 고른 지점이 떨어뜨릴 수 있는 곳이면 그곳을 따라감
  const current = options.some((o) => o.value === selectedSiteId)
    ? (selectedSiteId as string)
    : targetId
  const target = options.find((o) => o.value === current) ?? options[0]
  // 미리 보기: 요격망을 거친 실제 지름, 충돌 에너지, 충돌 겨울의 기온 하강
  const diameter = SIZES[sizeIndex]
  const effective = deflectedDiameter(diameter, structures, year)
  const energy = impactEnergyMt(effective)
  const cooling = impactPeakCooling(effective)

  return (
    <div className="grid gap-5">
      {/* 떨어질 곳 선택(바다 지점과 도시) */}
      <SelectField
        label={t('asteroid.target')}
        value={target.value}
        onChange={(id) => {
          setTargetId(id)
          select(id)
        }}
        options={options}
        description={t('asteroid.targetHelp')}
      />
      {/* 크기 슬라이더 */}
      <RangeField
        label={t('asteroid.diameter')}
        min={0}
        max={SIZES.length - 1}
        step={1}
        value={sizeIndex}
        onChange={setSizeIndex}
        valueText={formatDiameter(diameter, locale)}
        description={`${t(`asteroid.size${diameter}`)}. ${t('asteroid.assume')}`}
      />
      <div className="rounded-xs border border-line p-3 text-sm leading-relaxed">
        {effective === 0 ? (
          <p className="text-accent">{t('asteroid.deflected')}</p>
        ) : (
          <>
            <p>
              {t('asteroid.energy')}{' '}
              <strong className="display-num">
                {formatEnergy(energy, locale)}
              </strong>
              {effective < diameter
                ? ` ${t('asteroid.intercepted', { size: formatDiameter(effective, locale) })}`
                : ''}
            </p>
            <p className="text-muted">
              {t('asteroid.radii', {
                blast: formatNumber(blastRadiusKm(energy), 0),
                thermal: formatNumber(thermalRadiusKm(energy), 0),
              })}
              {cooling > 0
                ? ` · ${t('asteroid.winter', { c: cooling.toFixed(1) })}`
                : ''}
            </p>
          </>
        )}
      </div>
      {/* 충돌 버튼 */}
      <Button
        variant="danger"
        onClick={() => {
          setResult(triggerImpact(target.value, diameter))
          select(target.value)
        }}
      >
        {t('asteroid.trigger', { name: target.label })}
      </Button>
      <StatusMessage
        message={pick(result.message)}
        tone={result.ok ? 'info' : 'error'}
      />
    </div>
  )
}
