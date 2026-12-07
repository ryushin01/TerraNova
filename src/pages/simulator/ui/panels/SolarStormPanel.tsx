// 태양 폭풍 패널입니다: 세기를 골라 태양 폭풍을 일으키고, 정전·변압기 손상·위성 고장을 보여 줍니다.

import { useState } from 'react'
import { EMPTY_TEXT, siteName } from '../../model/text'
import {
  SOLAR_LEVELS,
  SOLAR_SPEC,
  solarStormImpacts,
} from '../../model/world/hazards'
import type { SolarLevel } from '../../model/world/types'
import { isActive } from '../../model/structure/types'
import { useWorldSampled } from '../../model/world/sampled'
import { useT } from '../i18n'
import { Button, ChoiceGroup, StatusMessage } from '@/shared/ui'

/** 결과별 글자색(변압기 손상·정전·막음) */
const OUTCOME_STYLE = {
  damaged: 'text-danger',
  outage: 'text-warn',
  protected: 'text-accent',
} as const

/** 태양 폭풍(코로나 질량 방출) 패널: 오로라가 내려오는 위도와 고위도 전력망·위성 피해 */
export function SolarStormPanel() {
  const { t, pick, locale } = useT()
  const structures = useWorldSampled((s) => s.structures)
  const year = useWorldSampled((s) => s.year)
  const solarStorms = useWorldSampled((s) => s.solarStorms)
  const triggerSolarStorm = useWorldSampled((s) => s.triggerSolarStorm)

  const [level, setLevel] = useState<SolarLevel>('g5')
  const [result, setResult] = useState({ message: EMPTY_TEXT, ok: true })

  // 미리 보기: 지금 세기로 폭풍이 오면 영향을 받을 도시(경보망 반영)
  const preview = solarStormImpacts(level, structures, year)
  const dark = preview.impacts.filter((i) => i.outcome !== 'protected')
  const damaged = preview.impacts.filter((i) => i.outcome === 'damaged')
  const shielded = preview.impacts.some((i) => i.outcome === 'protected')
  const latest = solarStorms.at(-1)

  return (
    <div className="grid gap-5">
      {/* 세기 선택(G3 ~ 캐링턴급) */}
      <ChoiceGroup<SolarLevel>
        legend={t('solar.level')}
        value={level}
        onChange={setLevel}
        columns={2}
        choices={SOLAR_LEVELS.map((value) => ({
          value,
          label: t(`solar.${value}`),
          hint: t('solar.hint', { lat: SOLAR_SPEC[value].auroraLat }),
        }))}
      />
      <p className="-mt-3 text-xs leading-relaxed text-muted">
        {t('solar.levelHelp')} {t('solar.explain')}
      </p>
      <div className="rounded-xs border border-line p-3 text-sm leading-relaxed">
        <p>
          {dark.length ? (
            <>
              <strong className="display-num">
                {t('solar.blackout', { n: dark.length })}
              </strong>
              {damaged.length
                ? ` · ${t('solar.damage', { n: damaged.length })}`
                : ''}
            </>
          ) : (
            t('solar.noCities')
          )}
          {preview.satellitesLost
            ? ` · ${t('solar.satellites', { n: preview.satellitesLost })}`
            : ''}
        </p>
        {shielded ||
        structures.some(
          (s) => s.kind === 'space-weather-shield' && isActive(s, year),
        ) ? (
          <p className="text-accent">{t('solar.shielded')}</p>
        ) : null}
      </div>
      {/* 태양 폭풍을 일으키는 버튼 */}
      <Button
        variant="danger"
        onClick={() => setResult(triggerSolarStorm(level))}
      >
        {t('solar.trigger')}
      </Button>
      <StatusMessage
        message={pick(result.message)}
        tone={result.ok ? 'info' : 'error'}
      />
      {latest?.impacts.length ? (
        // 가장 최근 폭풍의 도시별 결과 목록
        <section aria-labelledby="solar-impacts" className="grid gap-2">
          <h3 id="solar-impacts" className="label-caps">
            {t('solar.latest')}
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
                    {t('solar.magLat', {
                      lat: Math.round(Math.abs(impact.magLat)),
                    })}
                  </span>
                </span>
                <span
                  className={`font-semibold ${OUTCOME_STYLE[impact.outcome]}`}
                >
                  {t(`solar.outcome.${impact.outcome}`)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
