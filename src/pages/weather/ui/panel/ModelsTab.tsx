// 모델 비교 탭: 세 예보가 얼마나 모이는지를 표로.

import { useState } from 'react'
import { dayKey } from '../../model/forecast'
import { MODEL_NAMES } from '../../model/live'
import type { Comparison } from '../../model/live'
import { useWeather } from '../../model/store'
import { degrees, measure } from '../../model/units'
import { useT } from '../i18n'
import { MODEL_COLOURS } from './ForecastTab'
import { useClock } from './clock'
import css from './panel.module.css'

const numbers = (values: readonly (number | null | undefined)[]) =>
  values.filter((value): value is number => typeof value === 'number')

export function ModelsTab({
  comparison,
  zone,
}: {
  comparison?: Comparison
  zone?: string
}) {
  const { t } = useT()
  const units = useWeather((s) => s.settings.units)
  const clock = useClock(zone)
  const [now] = useState(() => Date.now())
  if (!comparison) return <p className={css.lead}>{t('models.none')}</p>
  const { times, series } = comparison
  const keys = [...new Set(times.map((time) => dayKey(time, zone)))]
  const today = dayKey(now, zone)
  const days = keys
    .map((key) => {
      const at = times.flatMap((time, i) =>
        dayKey(time, zone) === key ? [i] : [],
      )
      const models = series.map((model) => ({
        mean: numbers(at.map((i) => model.t[i])),
        rain: numbers(at.map((i) => model.rain[i])).reduce((a, b) => a + b, 0),
      }))
      return {
        key,
        noon: times[at[Math.floor(at.length / 2)]],
        full: at.length >= 6,
        models,
      }
    })
    .filter((day) => day.key >= today && day.full)
  const scale = measure('temp', units).from
  const spread = days
    .filter((day) => day.key > today)
    .map((day, i) => ({ day, lead: i + 1 }))
    // 하루·이틀·사흘·닷새·이레 뒤
    .filter(({ lead }) => [1, 2, 3, 5, 7].includes(lead))
    .map(({ day, lead }) => {
      const means = day.models
        .filter((model) => model.mean.length >= 6)
        .map(
          (model) => model.mean.reduce((a, b) => a + b, 0) / model.mean.length,
        )
      const mean = means.reduce((a, b) => a + b, 0) / means.length
      const wide = Math.sqrt(
        means.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
          Math.max(1, means.length - 1),
      )
      return {
        day,
        lead,
        mean,
        wide,
        low: Math.min(...means),
        high: Math.max(...means),
      }
    })
  return (
    <>
      <p className={css.lead}>
        {t('models.lead')}
        {comparison.away > 15 &&
          ` ${t('models.far', { n: Math.round(comparison.away) })}`}
      </p>
      <div
        className={css.table}
        role="region"
        aria-label={t('models.agree')}
        tabIndex={0}
      >
        <table>
          <thead>
            <tr>
              <th scope="col">{t('models.day')}</th>
              <th scope="col">{t('models.mean')}</th>
              <th scope="col">{t('models.range')}</th>
              <th scope="col">{t('models.agree')}</th>
            </tr>
          </thead>
          <tbody>
            {spread.map(({ day, lead, mean, wide, low, high }) => (
              <tr key={day.key}>
                <th scope="row">
                  {t('models.plus', { n: lead })}{' '}
                  <small>{clock.day(day.noon)}</small>
                </th>
                <td>
                  {scale(mean).toFixed(1)}° ±{' '}
                  {(wide * (units === 'us' ? 1.8 : 1)).toFixed(1)}
                </td>
                <td>
                  {degrees(low, units)}~{degrees(high, units)}
                </td>
                <td data-agree={wide < 1 ? 'yes' : wide < 2 ? 'mostly' : 'no'}>
                  {t(
                    wide < 1
                      ? 'models.yes'
                      : wide < 2
                        ? 'models.mostly'
                        : 'models.no',
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className={css.heading}>{t('models.totals')}</h3>
      <div
        className={css.table}
        role="region"
        aria-label={t('models.totals')}
        tabIndex={0}
      >
        <table>
          <thead>
            <tr>
              <th scope="col">{t('models.date')}</th>
              {MODEL_NAMES.map((name, i) => (
                <th key={name} scope="col" style={{ color: MODEL_COLOURS[i] }}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.key}>
                <th scope="row">{clock.day(day.noon)}</th>
                {day.models.map((model, i) => (
                  <td key={MODEL_NAMES[i]}>
                    {model.mean.length
                      ? `${degrees(Math.max(...model.mean), units)} · ${model.rain.toFixed(1)}mm`
                      : '–'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
