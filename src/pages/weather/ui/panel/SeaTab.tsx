// 바다 탭: 파도·물 온도·해류와 열흘의 파도 높이.

import { valueAt } from '../../model/data'
import type { PointForecast } from '../../model/data'
import { useWeather } from '../../model/store'
import {
  compass,
  degrees,
  measure,
  windFrom,
  withUnit,
} from '../../model/units'
import { useT } from '../i18n'
import { dayMarks } from './ForecastTab'
import { Card, TimeChart } from './cards'
import { useClock } from './clock'
import css from './panel.module.css'

export function SeaTab({
  point,
  zone,
}: {
  point: PointForecast
  zone?: string
}) {
  const { t, locale } = useT()
  const units = useWeather((s) => s.settings.units)
  const time = useWeather((s) => s.time)
  const clock = useClock(zone)
  const now = (name: string) => valueAt(point, name, time)
  const wave = now('wave')
  const [u, v] = [now('cu'), now('cv')]
  const line = point.series.wave
  const { from, label } = measure('wave', units)
  return (
    <>
      <Card title={t('sea.wave')}>
        <strong>{withUnit(wave, 'wave', units)}</strong>
        <p>
          {t(
            wave < 0.5
              ? 'sea.calm'
              : wave < 1.5
                ? 'sea.slight'
                : wave < 3.5
                  ? 'sea.rough'
                  : 'sea.high',
          )}
        </p>
      </Card>
      <Card title={t('sea.period')}>
        <strong>{withUnit(now('period'), 'second', units)}</strong>
        <p>
          {t('sea.from')}: {compass(now('from'), locale)}
        </p>
      </Card>
      <Card title={t('sea.temp')}>
        <strong>{degrees(now('sea'), units)}</strong>
      </Card>
      <Card title={t('sea.current')}>
        <strong>{withUnit(Math.hypot(u, v), 'speed', units)}</strong>
        <p>
          {t('sea.currentTo', {
            // 해류는 흘러가는 쪽으로 부르므로 바람과 반대
            d: compass(windFrom(u, v) + 180, locale),
            w: withUnit(Math.hypot(u, v), 'speed', units),
          })}
        </p>
      </Card>
      {line && (
        <section className={css.card} data-wide>
          <h3>{t('sea.height')}</h3>
          <TimeChart
            times={line.time}
            lines={[
              {
                name: t('sea.height'),
                colour: '#4fd0c8',
                values: line.value.map(from),
              },
            ]}
            fill
            height={130}
            label={t('sea.height')}
            format={(value) => String(Number(value.toFixed(1)))}
            when={clock.full}
            day={dayMarks(line.time, clock.weekday, zone)}
          />
          <p className={css.hint}>
            {t('graph.hint')} · {label}
          </p>
        </section>
      )}
      <p className={css.hint}>{t('sea.safety')}</p>
    </>
  )
}
