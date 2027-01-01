// 공기 탭: 높은 하늘의 값들. 지금과 가장 가까운 시각(첫 24시간)의 것을 씁니다.

import { valueAt } from '../../model/data'
import type { PointForecast } from '../../model/data'
import { usePanelTime, useWeather } from '../../model/store'
import { compass, degrees, windFrom, withUnit } from '../../model/units'
import { useT } from '../i18n'
import type { MessageKey } from '../i18n'
import css from './panel.module.css'

export function AirTab({ point }: { point: PointForecast }) {
  const { t, locale } = useT()
  const units = useWeather((s) => s.settings.units)
  const time = usePanelTime()
  const now = (name: string) => valueAt(point, name, time)
  const speed = (value: number) => withUnit(value, 'speed', units)
  const [u, v] = [now('gu'), now('gv')]
  const rows: [MessageKey, MessageKey, string][] = [
    ['air.cape', 'air.capeNote', withUnit(now('cape'), 'energy', units)],
    ...(Number.isFinite(now('cin'))
      ? ([
          ['air.cin', 'air.cinNote', withUnit(now('cin'), 'energy', units)],
        ] satisfies [MessageKey, MessageKey, string][])
      : []),
    ['air.gh500', 'air.gh500Note', withUnit(now('gh500'), 'decametre', units)],
    ['air.t850', 'air.t850Note', degrees(now('t850'), units)],
    ['air.r700', 'air.r700Note', `${Math.round(now('r700'))}%`],
    ['air.jet', 'air.jetNote', speed(now('jet'))],
    ['air.shear', 'air.shearNote', speed(now('shear'))],
    ['air.zero', 'air.zeroNote', withUnit(now('zero'), 'height', units)],
    ['air.vort', 'air.vortNote', `${now('vort').toFixed(1)} ×10⁻⁵/s`],
  ]
  // 적도 가까이에서는 지균풍이 뜻을 잃어 비어 있음
  if (Number.isFinite(u))
    rows.push([
      'air.geo',
      'air.geoNote',
      `${speed(Math.hypot(u, v))} ${compass(windFrom(u, v), locale)}`,
    ])
  return (
    <>
      <dl className={css.air}>
        {rows.map(([name, note, value]) => (
          <div key={name}>
            <dt>
              {t(name)}
              <small>{t(note)}</small>
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className={css.hint}>{t('air.note')}</p>
    </>
  )
}
