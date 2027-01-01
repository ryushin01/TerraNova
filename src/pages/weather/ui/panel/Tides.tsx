// 물때: 지금 물 높이와 다음 만조·간조, 오늘의 곡선, 이레의 표.

import { useMemo, useState } from 'react'
import { dayKey } from '../../model/forecast'
import { tideTurns } from '../../model/tides'
import { useWeather } from '../../model/store'
import { measure } from '../../model/units'
import { useT } from '../i18n'
import { TimeChart } from './cards'
import { useClock } from './clock'
import type { Tide } from './useTide'
import css from './panel.module.css'

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** 앞으로 오는 만조·간조 */
function useTurns(tide: Tide, from: number, hours: number) {
  // 1분 안에서 다시 그릴 때는 다시 셈하지 않음
  const start = Math.floor(from / 60_000) * 60_000
  return useMemo(
    () => tideTurns(tide.height, start, hours),
    [tide, start, hours],
  )
}

/** 탭 아래의 한 줄: 물이 드는지 나는지와 다음 물때 */
export function TideNote({
  tide,
  zone,
  onOpen,
}: {
  tide: Tide
  zone?: string
  onOpen: () => void
}) {
  const { t } = useT()
  const clock = useClock(zone)
  const time = useWeather((s) => s.time)
  const turns = useTurns(tide, time, 30)
  if (turns.length < 2) return null
  const [next, then] = turns
  return (
    <section className={css.tideNote}>
      <div>
        <b>{t(next.high ? 'tide.in' : 'tide.out')}</b>
        <p>
          {t(next.high ? 'tide.highLow' : 'tide.lowHigh', {
            a: clock.time(next.time),
            b: clock.time(then.time),
          })}
        </p>
      </div>
      <button type="button" onClick={onOpen}>
        {t('tide.all')}
      </button>
    </section>
  )
}

export function Tides({ tide, zone }: { tide: Tide; zone?: string }) {
  const { t } = useT()
  const clock = useClock(zone)
  const units = useWeather((s) => s.settings.units)
  const time = useWeather((s) => s.time)
  const { from, label } = measure('tide', units)
  const show = (height: number) =>
    `${height < 0 ? '−' : '+'}${Math.abs(from(height)).toFixed(2)} ${label}`
  // 그 자리의 자정부터 이레
  const [h, m] = clock.time(time).split(':').map(Number)
  const midnight = Math.floor(time / 60_000) * 60_000 - (h * 60 + m) * 60_000
  const turns = useTurns(tide, midnight, 7 * 24)
  const [picked, setPicked] = useState(0)
  const days = Array.from({ length: 7 }, (_, i) => {
    const noon = midnight + i * DAY + 12 * HOUR
    const key = dayKey(noon, zone)
    const list = turns.filter((turn) => dayKey(turn.time, zone) === key)
    const heights = list.map((turn) => turn.height)
    return {
      key,
      name: i ? clock.day(noon) : t('day.today'),
      list,
      range: Math.max(...heights) - Math.min(...heights),
    }
  })
  const ranges = days.map((day) => day.range).filter(Number.isFinite)
  const middle = (Math.max(...ranges) + Math.min(...ranges)) / 2
  const swing = Math.max(...ranges) - Math.min(...ranges)
  const now = tide.height(time)
  const ahead = turns.filter((turn) => turn.time > time).slice(0, 2)
  const wait = (at: number) => {
    const minutes = Math.round((at - time) / 60_000)
    return t('tide.wait', { h: Math.floor(minutes / 60), m: minutes % 60 })
  }
  const start = midnight + picked * DAY
  const times = Array.from({ length: 97 }, (_, i) => start + i * 900_000)
  return (
    <>
      <h3 className={css.heading}>{t('tide.title')}</h3>
      <section className={css.card} data-wide>
        <div className={css.tideNow}>
          <div>
            <h3>{t('tide.now')}</h3>
            <strong>{show(now)}</strong>
            <small>
              {t(ahead.at(0)?.high ? 'tide.rising' : 'tide.falling')} ·{' '}
              {t('tide.datum')}
            </small>
          </div>
          <ul>
            {ahead.map((turn) => (
              <li key={turn.time}>
                {t(turn.high ? 'tide.highAt' : 'tide.lowAt', {
                  t: clock.time(turn.time),
                })}
                <small>
                  {wait(turn.time)} · {show(turn.height)}
                </small>
              </li>
            ))}
          </ul>
        </div>
        <div role="group" aria-label={t('tide.day')} className={css.kinds}>
          {days.map((day, i) => (
            <button
              key={day.key}
              type="button"
              aria-pressed={i === picked}
              onClick={() => setPicked(i)}
            >
              {day.name}
            </button>
          ))}
        </div>
        <TimeChart
          times={times}
          lines={[
            {
              name: t('tide.title'),
              colour: '#4fd0c8',
              values: times.map((at) => from(tide.height(at))),
            },
          ]}
          fill
          height={130}
          label={`${t('tide.title')}: ${days[picked].name}`}
          format={(value) => value.toFixed(1)}
          when={clock.time}
          day={(at) =>
            (at - start) % (6 * HOUR) === 0 && at < start + DAY
              ? clock.time(at)
              : undefined
          }
        />
        <p className={css.turns}>
          {days[picked].list.map((turn) => (
            <span key={turn.time}>
              {clock.time(turn.time)} · {show(turn.height)}
            </span>
          ))}
        </p>
      </section>
      <section className={css.card} data-wide>
        <h3>{t('tide.week')}</h3>
        <ul className={css.tideDays}>
          {days.map((day) => (
            <li key={day.key}>
              <b>{day.name}</b>
              <p>
                {day.list.map((turn) => (
                  <span key={turn.time} data-high={turn.high}>
                    <span className="sr-only">
                      {t(turn.high ? 'tide.high' : 'tide.low')}{' '}
                    </span>
                    <span aria-hidden="true">{turn.high ? '▲' : '▽'}</span>{' '}
                    {clock.time(turn.time)} {show(turn.height)}
                  </span>
                ))}
              </p>
              <small>
                {Number.isFinite(day.range) &&
                  `${from(day.range).toFixed(2)} ${label}`}
                {/* 물때의 차가 크게 벌어진 이레에서만 사리·조금을 적음 */}
                {swing > 0.15 && Math.abs(day.range - middle) > swing * 0.3 && (
                  <em>{t(day.range > middle ? 'tide.spring' : 'tide.neap')}</em>
                )}
              </small>
            </li>
          ))}
        </ul>
      </section>
      <p className={css.hint}>
        {tide.gauge
          ? t('tide.gauge', { name: tide.gauge, n: Math.round(tide.away) })
          : t('tide.model')}{' '}
        {t('tide.care')}
      </p>
    </>
  )
}
