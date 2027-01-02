// 평년과 견주기: 오늘 최고 기온이 이맘때치고 어떤지, 지난 45일과 앞으로 열흘, 한 해의 흐름.

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Source } from '../../api/load'
import { spotRecentQuery } from '../../api/now'
import { normalsQuery, recentQuery } from '../../api/queries'
import type { Day } from '../../model/forecast'
import { normalOn, rank, recentAt } from '../../model/normals'
import type { Normal } from '../../model/normals'
import { useWeather } from '../../model/store'
import type { Place } from '../../model/store'
import { degrees, measure } from '../../model/units'
import { useT } from '../i18n'
import { useClock } from './clock'
import css from './panel.module.css'

const DAY = 86_400_000
const WIDTH = 366
const HEIGHT = 178
const LEFT = 30
const FLOOR = 158

export function NormalCard({
  source,
  place,
  days,
}: {
  source: Source
  place: Place
  days: readonly Day[]
}) {
  const { t } = useT()
  const units = useWeather((s) => s.settings.units)
  const clock = useClock(place.zone)
  const [year, setYear] = useState(false)
  const { data: months } = useQuery(normalsQuery(place))
  const stored = useQuery(recentQuery(source))
  const nearby = stored.data ? recentAt(stored.data, place) : []
  // 받아 둔 도시에서 멀면 그 자리를 바로 물어봄(평년값이 있는 땅만)
  const spot = useQuery({
    ...spotRecentQuery(place),
    enabled: Boolean(months) && !stored.isLoading && !nearby.length,
  })
  // 바다 위에는 평년값이 없음
  if (!months || !days.length) return null
  const today = days[0]
  const normal = normalOn(months, today.noon)
  const past = nearby.length
    ? nearby
    : spot.data
      ? recentAt(spot.data, place)
      : []
  const { from } = measure('temp', units)
  const gap = Math.round(from(today.high)) - Math.round(from(normal.high))
  const place10 = rank(today.high, normal)
  // 가로: 지난 45일과 열흘, 또는 한 해
  const first = year
    ? Date.UTC(new Date(today.noon).getUTCFullYear(), 0, 1)
    : today.noon - 45 * DAY
  const last = year ? first + 364 * DAY : today.noon + 9 * DAY
  const x = (time: number) =>
    LEFT + ((time - first) / (last - first)) * (WIDTH - LEFT - 4)
  const steps = Array.from(
    { length: 56 },
    (_, i) => first + ((last - first) * i) / 55,
  )
  const band = steps.map((time) => ({ time, ...normalOn(months, time) }))
  const inside = (time: number) => time >= first && time <= last
  const real = past.filter((day) => inside(day.time))
  const ahead = days.filter((day) => inside(day.noon))
  const all = [
    ...band.flatMap((row) => [row.highHigh, row.lowLow]),
    ...real.flatMap((row) => [row.high, row.low]),
    ...ahead.flatMap((row) => [row.high, row.low]),
  ].map(from)
  const low = Math.floor(Math.min(...all) / 10) * 10
  const high = Math.ceil(Math.max(...all) / 10) * 10
  const y = (celsius: number) =>
    8 + (1 - (from(celsius) - low) / (high - low)) * (FLOOR - 14)
  const path = (rows: readonly { time: number; value: number }[]) =>
    rows
      .map(
        ({ time, value }, i) =>
          `${i ? 'L' : 'M'}${x(time).toFixed(1)} ${y(value).toFixed(1)}`,
      )
      .join('')
  const line = (kind: keyof Normal) =>
    path(band.map((row) => ({ time: row.time, value: row[kind] })))
  const area = (top: keyof Normal, bottom: keyof Normal) =>
    `${line(top)}${path([...band].reverse().map((row) => ({ time: row.time, value: row[bottom] }))).replace('M', 'L')}Z`
  const ticks = year
    ? [0, 3, 6, 9].map((month) =>
        Date.UTC(new Date(first).getUTCFullYear(), month, 15),
      )
    : [-45, -30, -15].map((day) => today.noon + day * DAY)
  // 지난 날의 끝과 오늘을 이어 흰 줄이 끊기지 않게
  const joined = [
    ...real.slice(-1).map((day) => ({ noon: day.time, ...day })),
    ...ahead,
  ]
  return (
    <section className={css.card} data-wide>
      <header className={css.cardHead}>
        <h3>{t('normal.title')}</h3>
        <div role="group" aria-label={t('normal.span')} className={css.span}>
          {[false, true].map((whole) => (
            <button
              key={String(whole)}
              type="button"
              aria-pressed={whole === year}
              onClick={() => setYear(whole)}
            >
              {t(whole ? 'normal.year' : 'normal.now')}
            </button>
          ))}
        </div>
      </header>
      <p className={css.verdict}>
        {gap === 0
          ? t('normal.same', { n: degrees(normal.high, units) })
          : t(gap > 0 ? 'normal.above' : 'normal.below', {
              g: Math.abs(gap),
              n: degrees(normal.high, units),
            })}
        <small>
          {t(`normal.${place10}`)}{' '}
          {t('normal.low', { n: degrees(normal.low, units) })}
        </small>
      </p>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className={css.normal}
        role="img"
        aria-label={t('normal.chart', {
          h: degrees(today.high, units),
          l: degrees(today.low, units),
          a: degrees(normal.high, units),
          b: degrees(normal.low, units),
        })}
      >
        {Array.from({ length: (high - low) / 10 + 1 }, (_, i) => low + i * 10)
          .filter((_, i, list) => list.length < 6 || i % 2 === 0)
          .map((value) => {
            const at = 8 + (1 - (value - low) / (high - low)) * (FLOOR - 14)
            return (
              <g key={value}>
                <path
                  d={`M${LEFT} ${at}H${WIDTH - 4}`}
                  stroke="rgb(150 190 255 / 12%)"
                />
                <text x={LEFT - 5} y={at + 3} textAnchor="end">
                  {value}°
                </text>
              </g>
            )
          })}
        <path
          d={area('highHigh', 'highLow')}
          fill="#b87333"
          fillOpacity=".38"
        />
        <path d={area('lowHigh', 'lowLow')} fill="#3b82b0" fillOpacity=".36" />
        <path d={line('high')} fill="none" stroke="#f2a03d" strokeWidth="1.6" />
        <path d={line('low')} fill="none" stroke="#4aa0dc" strokeWidth="1.6" />
        {(['high', 'low'] as const).map((side) => (
          <g
            key={side}
            fill="none"
            stroke="#fff"
            strokeWidth="1.5"
            strokeLinejoin="round"
          >
            <path
              d={path(
                real.map((day) => ({ time: day.time, value: day[side] })),
              )}
            />
            <path
              d={path(
                joined.map((day) => ({ time: day.noon, value: day[side] })),
              )}
              strokeDasharray="1.5 2.6"
              strokeLinecap="round"
            />
          </g>
        ))}
        <path
          d={`M${x(today.noon)} 6V${FLOOR}`}
          stroke="#fff"
          strokeOpacity=".45"
        />
        <circle
          cx={x(today.noon)}
          cy={y(today.high)}
          r="3.2"
          fill="#f2a03d"
          stroke="#fff"
        />
        <circle
          cx={x(today.noon)}
          cy={y(today.low)}
          r="3.2"
          fill="#4aa0dc"
          stroke="#fff"
        />
        {ticks.map((time) => (
          <text
            key={time}
            x={x(time)}
            y={HEIGHT - 6}
            textAnchor={time === first ? 'start' : 'middle'}
          >
            {clock.date(time)}
          </text>
        ))}
        {!year && (
          <text
            x={x(today.noon)}
            y={HEIGHT - 6}
            textAnchor="middle"
            data-strong
          >
            {t('day.today')}
          </text>
        )}
      </svg>
      <p className={css.legend}>
        <span>
          <i data-box style={{ background: '#b87333' }} /> {t('normal.highs')}
        </span>
        <span>
          <i data-box style={{ background: '#3b82b0' }} /> {t('normal.lows')}
        </span>
        {real.length > 0 && (
          <span>
            <i style={{ background: '#fff' }} /> {t('normal.line')}
          </span>
        )}
      </p>
      <p>
        {t('normal.rare', {
          a: degrees(normal.highRare, units),
          b: degrees(normal.lowRare, units),
        })}
      </p>
      <p className={css.hint}>{t('normal.note')}</p>
    </section>
  )
}
