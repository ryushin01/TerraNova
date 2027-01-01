// 예보 탭: 시간별, 열흘, 낱낱의 값 카드, 해와 달, 위성 통과, 그래프.

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Source } from '../../api/load'
import { orbitsQuery } from '../../api/queries'
import { valueAt } from '../../model/data'
import type { PointForecast } from '../../model/data'
import {
  conditionAt,
  dayKey,
  feelsLike,
  humidity,
  rainAhead,
  sampleAt,
} from '../../model/forecast'
import type { Day } from '../../model/forecast'
import type { Comparison, nearestStation } from '../../model/live'
import { MODEL_NAMES } from '../../model/live'
import {
  satelliteName,
  sunAltitude,
  sunTimes,
  visiblePasses,
} from '../../model/sky'
import { set, useWeather } from '../../model/store'
import type { Place } from '../../model/store'
import {
  compass,
  degrees,
  measure,
  reading,
  windFrom,
  withUnit,
} from '../../model/units'
import { useT } from '../i18n'
import { MoonCard } from './MoonCard'
import { NormalCard } from './NormalCard'
import { WeatherIcon } from './WeatherIcon'
import { Card, Compass, PressureDial, SunPath, TimeChart } from './cards'
import { useClock } from './clock'
import css from './panel.module.css'

const HOUR = 3_600_000
export const MODEL_COLOURS = ['#7cc4ff', '#f2b04a', '#7fe0b4'] as const

/** 시간대마다 첫 눈금에 요일을 적음 */
export const dayMarks = (
  times: readonly number[],
  name: (time: number) => string,
  zone?: string,
) => {
  const marks = new Map<number, string>()
  times.forEach((time, i) => {
    if (i && dayKey(time, zone) !== dayKey(times[i - 1], zone))
      marks.set(time, name(time))
  })
  return (time: number) => marks.get(time)
}

function Hours({ point, zone }: { point: PointForecast; zone?: string }) {
  const { t } = useT()
  const units = useWeather((s) => s.settings.units)
  const time = useWeather((s) => s.time)
  const clock = useClock(zone)
  const times = [
    time,
    ...(point.series.t?.time ?? []).filter((at) => at > time).slice(0, 15),
  ]
  const rows = times.map((at) => sampleAt(point, at))
  const low = Math.min(...rows.map((row) => row.t))
  const span = Math.max(1, Math.max(...rows.map((row) => row.t)) - low)
  return (
    <section className={css.card} data-wide>
      <h3>{t('hour.title')}</h3>
      <ol className={css.hours} tabIndex={0} aria-label={t('hour.title')}>
        {rows.map((row, i) => (
          <li key={row.time}>
            <span>{i ? clock.hour(row.time) : t('hour.now')}</span>
            <WeatherIcon sign={conditionAt(point, row.time).sign} />
            <small>
              {row.rain >= 0.1 ? reading(row.rain, 'rain', units) : ''}
            </small>
            <i style={{ top: `${76 + (1 - (row.t - low) / span) * 22}px` }} />
            <b>{degrees(row.t, units)}</b>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** 기온 범위 띠의 색: 찬 쪽은 푸르고 더운 쪽은 붉음 */
const tint = (t: number) =>
  ['#8c7bf0', '#4a86e8', '#4fd0c8', '#a8e07a', '#f2c95c', '#f0844a', '#dc463b'][
    Math.min(6, Math.max(0, Math.round((t + 18) / 9)))
  ]

function Days({
  days,
  time,
  zone,
}: {
  days: readonly Day[]
  time: number
  zone?: string
}) {
  const { t, pick } = useT()
  const units = useWeather((s) => s.settings.units)
  const clock = useClock(zone)
  const low = Math.min(...days.map((day) => day.low))
  const span = Math.max(1, Math.max(...days.map((day) => day.high)) - low)
  const rain = measure('rain', units)
  return (
    <section className={css.card} data-wide>
      <h3>{t('day.title')}</h3>
      <ol className={css.days}>
        {days.map((day) => {
          const today = day.key === dayKey(time, zone)
          const name = today ? t('day.today') : clock.day(day.noon)
          return (
            <li key={day.key}>
              <button
                type="button"
                aria-label={`${name}, ${pick(day.condition.name)}, ${degrees(day.low, units)}–${degrees(day.high, units)}. ${t('day.go', { d: name })}`}
                onClick={() => set({ time: day.noon, playing: false })}
              >
                <span>{name}</span>
                <span className={css.sign}>
                  <WeatherIcon sign={day.condition.sign} />
                  {day.rain >= 0.2 && (
                    <small>
                      {rain.from(day.rain).toFixed(rain.digits)}
                      {units === 'us' ? ' in' : ' mm'}
                    </small>
                  )}
                </span>
                <em>{pick(day.condition.name)}</em>
                <span>{degrees(day.low, units)}</span>
                <span className={css.range}>
                  <i
                    style={{
                      left: `${((day.low - low) / span) * 100}%`,
                      right: `${100 - ((day.high - low) / span) * 100}%`,
                      background: `linear-gradient(90deg, ${tint(day.low)}, ${tint(day.high)})`,
                    }}
                  />
                </span>
                <b>{degrees(day.high, units)}</b>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

const GRAPHS = [
  'temp',
  'feels',
  'rain',
  'wind',
  'pressure',
  'humidity',
  'cloud',
] as const

function Graph({ point, zone }: { point: PointForecast; zone?: string }) {
  const { t } = useT()
  const units = useWeather((s) => s.settings.units)
  const clock = useClock(zone)
  const [kind, setKind] = useState<(typeof GRAPHS)[number]>('temp')
  const times = point.series.t?.time ?? []
  const values = times.map((time) => {
    const row = sampleAt(point, time)
    switch (kind) {
      case 'temp':
        return row.t
      case 'feels':
        return feelsLike(row.t, row.dew, row.wind).value
      case 'rain':
        return row.rain
      case 'wind':
        return row.wind
      case 'pressure':
        return row.pressure
      case 'humidity':
        return humidity(row.t, row.dew)
      case 'cloud':
        return row.cloud
    }
  })
  const unit = (
    {
      temp: 'temp',
      feels: 'temp',
      rain: 'rain',
      wind: 'speed',
      pressure: 'pressure',
      humidity: 'percent',
      cloud: 'percent',
    } as const
  )[kind]
  const { from, label } = measure(unit, units)
  return (
    <section className={css.card} data-wide>
      <div role="group" aria-label={t('graph.pick')} className={css.kinds}>
        {GRAPHS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === kind}
            onClick={() => setKind(id)}
          >
            {t(`graph.${id}`)}
          </button>
        ))}
      </div>
      <TimeChart
        times={times}
        lines={[
          {
            name: t(`graph.${kind}`),
            colour: kind === 'rain' ? '#6fb6ff' : '#f2b04a',
            values: values.map(from),
          },
        ]}
        fill
        height={130}
        label={`${t('graph.title')}: ${t(`graph.${kind}`)}`}
        format={(value) =>
          `${Number(value.toFixed(1))}${unit === 'temp' ? '°' : ''}`
        }
        when={clock.full}
        day={dayMarks(times, clock.weekday, zone)}
      />
      <p className={css.hint}>
        {t('graph.hint')} · {label}
      </p>
    </section>
  )
}

const QUASAR = 'https://ryushin01.github.io/beyond-the-quasar/'

function Passes({
  source,
  point,
  zone,
}: {
  source: Source
  point: PointForecast
  zone?: string
}) {
  const { t, pick, locale } = useT()
  const clock = useClock(zone)
  const { data: rows } = useQuery(orbitsQuery(source))
  const live = useWeather((s) => s.live)
  const [all, setAll] = useState(false)
  const [now] = useState(() => Date.now())
  // 계산이 수십 ms라 자리나 자료가 바뀔 때만 다시 함
  const passes = useMemo(
    () => (rows?.length ? visiblePasses(rows, point.at, now, 36) : []),
    [rows, point.at, now],
  )
  if (!rows?.length) return null
  const shown = all ? passes : passes.slice(0, 3)
  return (
    <section className={css.passes}>
      <header>
        <h3>{t('pass.title')}</h3>
        <button
          type="button"
          aria-pressed={live.includes('satellites')}
          onClick={() =>
            set({
              live: live.includes('satellites')
                ? live.filter((id) => id !== 'satellites')
                : [...live, 'satellites'],
            })
          }
        >
          {t('pass.show')}
        </button>
      </header>
      {!passes.length && <p className={css.hint}>{t('pass.none')}</p>}
      <ul>
        {shown.map((pass) => {
          const cloud = valueAt(point, 'cloud', pass.start)
          return (
            <li
              key={`${pass.name}${pass.start}`}
              data-bright={/ISS|TIANHE|CSS/.test(pass.name)}
            >
              <b>{pick(satelliteName(pass.name))}</b>
              <time>{clock.full(pass.start)}</time>
              <p>
                {t('pass.way', {
                  a: compass(pass.from, locale),
                  b: compass(pass.to, locale),
                  n: Math.round(pass.top),
                  m: Math.max(1, Math.round((pass.end - pass.start) / 60_000)),
                })}
              </p>
              <p
                data-sky={cloud < 35 ? 'clear' : cloud < 75 ? 'some' : 'cloudy'}
              >
                {t(
                  cloud < 35
                    ? 'pass.clear'
                    : cloud < 75
                      ? 'pass.some'
                      : 'pass.cloudy',
                )}
              </p>
            </li>
          )
        })}
      </ul>
      {!all && passes.length > 3 && (
        <button type="button" className={css.link} onClick={() => setAll(true)}>
          {t('pass.more', { n: passes.length })}
        </button>
      )}
      <a className={css.link} href={QUASAR}>
        {t('pass.quasar')} →
      </a>
      <p className={css.hint}>{t('pass.note')}</p>
    </section>
  )
}

export function ForecastTab({
  source,
  point,
  place,
  days,
  station,
  comparison,
}: {
  source: Source
  point: PointForecast
  place: Place
  days: readonly Day[]
  station: ReturnType<typeof nearestStation>
  comparison?: Comparison
}) {
  const { t, locale } = useT()
  const units = useWeather((s) => s.settings.units)
  const time = useWeather((s) => s.time)
  const clock = useClock(place.zone)
  const now = sampleAt(point, time)
  const feels = feelsLike(now.t, now.dew, now.wind)
  const damp = humidity(now.t, now.dew)
  const rain = rainAhead(point, time)
  const rainUnit = units === 'us' ? 'in' : 'mm'
  const trend =
    valueAt(point, 'msl', time + 6 * HOUR) - valueAt(point, 'msl', time)
  const from = windFrom(now.u, now.v)
  const speed = (value: number) => withUnit(value, 'speed', units)
  const storm = Math.max(
    0,
    ...Array.from({ length: 5 }, (_, i) =>
      valueAt(point, 'cape', time + i * 6 * HOUR),
    ).filter(Number.isFinite),
  )
  // 그 자리의 자정. 시각 표기로 지난 시간을 되짚음
  const [h, m] = clock.time(time).split(':').map(Number)
  const midnight = time - ((h * 60 + m) * 60_000 + (time % 60_000))
  const sun = sunTimes(place, midnight)
  const heights = Array.from({ length: 97 }, (_, i) =>
    sunAltitude(place, midnight + i * 900_000),
  )
  return (
    <>
      <Hours point={point} zone={place.zone} />
      <Days days={days} time={time} zone={place.zone} />
      <NormalCard source={source} place={place} days={days} />
      <Card icon="🌡" title={t('feels.title')}>
        <strong>{degrees(feels.value, units)}</strong>
        <small>{t(`feels.by.${feels.by}`)}</small>
        <p>{t(`feels.${feels.by}`)}</p>
      </Card>
      <Card icon="💧" title={t('humid.title')}>
        <strong>{Math.round(damp)}%</strong>
        <span className={css.meter}>
          <i style={{ width: `${damp}%` }} />
        </span>
        <p>{t('humid.dew', { t: degrees(now.dew, units) })}</p>
      </Card>
      <Card icon="🧭" title={t('wind.title')} wide>
        <div className={css.windy}>
          <Compass
            from={from}
            speed={reading(now.wind, 'speed', units)}
            unit={measure('speed', units).label}
            points={
              locale === 'ko' ? ['북', '동', '남', '서'] : ['N', 'E', 'S', 'W']
            }
          />
          <p>
            <span>{t('wind.mean', { w: speed(now.wind) })}</span>
            <span>{t('wind.gust', { w: speed(now.gust) })}</span>
            <span>
              {t('wind.from', {
                d: compass(from, locale),
                n: Math.round(from),
              })}
            </span>
          </p>
        </div>
      </Card>
      <Card icon="🌧" title={t('rain.title')}>
        <strong>
          {measure('rain', units)
            .from(rain.day)
            .toFixed(measure('rain', units).digits)}{' '}
          {rainUnit}
        </strong>
        <small>{t('rain.day')}</small>
        <p>
          {rain.next === undefined
            ? t('rain.none')
            : t('rain.next', { d: clock.full(rain.next) })}
        </p>
      </Card>
      <Card icon="⏲" title={t('press.title')}>
        <div className={css.dial}>
          <PressureDial value={now.pressure} />
          <span>
            {t(
              trend > 1 ? 'press.up' : trend < -1 ? 'press.down' : 'press.flat',
            )}
          </span>
        </div>
      </Card>
      <Card icon="🌅" title={t('sun.title')} wide>
        <SunPath heights={heights} now={(time - midnight) / (24 * HOUR)} />
        <p className={css.ends}>
          {sun.rise || sun.set ? (
            <>
              <span>
                {sun.rise && t('sun.rise', { t: clock.time(sun.rise) })}
              </span>
              <span>{sun.set && t('sun.set', { t: clock.time(sun.set) })}</span>
            </>
          ) : (
            t(heights[48] > 0 ? 'sun.up' : 'sun.down')
          )}
        </p>
      </Card>
      <MoonCard point={point} place={place} time={time} />
      <Card icon="☁️" title={t('cloud.title')}>
        <strong>{Math.round(now.cloud)}%</strong>
        <p>
          {t(
            now.cloud < 30
              ? 'cloud.few'
              : now.cloud < 70
                ? 'cloud.some'
                : 'cloud.many',
          )}
        </p>
      </Card>
      {station?.station.visibility ? (
        <Card icon="👁" title={t('see.title')}>
          <strong>
            {units === 'metric'
              ? `${station.station.visibility} km`
              : `${(station.station.visibility / 1.609).toFixed(1)} mi`}
          </strong>
          <p>{t('see.from', { n: Math.round(station.away) })}</p>
        </Card>
      ) : null}
      <Card icon="⚡" title={t('storm.title')}>
        <strong>{Math.round(storm)}</strong>
        <small>{t('storm.unit')}</small>
        <p>
          {t(
            storm < 300
              ? 'storm.low'
              : storm < 1000
                ? 'storm.mid'
                : 'storm.high',
          )}
        </p>
      </Card>
      <Passes source={source} point={point} zone={place.zone} />
      <Graph point={point} zone={place.zone} />
      {comparison && <EveryModel comparison={comparison} zone={place.zone} />}
    </>
  )
}

function EveryModel({
  comparison,
  zone,
}: {
  comparison: Comparison
  zone?: string
}) {
  const { t } = useT()
  const units = useWeather((s) => s.settings.units)
  const clock = useClock(zone)
  const times = comparison.times.slice(0, 25)
  const { from } = measure('temp', units)
  return (
    <section className={css.card} data-wide>
      <h3>{t('every.title')}</h3>
      <TimeChart
        times={times}
        lines={comparison.series.map(({ t: values }, i) => ({
          name: MODEL_NAMES[i],
          colour: MODEL_COLOURS[i],
          values: values
            .slice(0, 25)
            .map((value) => (value === null ? null : from(value))),
        }))}
        bars={comparison.series[0].rain.slice(0, 25)}
        height={170}
        label={t('every.title')}
        format={(value) => `${Math.round(value)}°`}
        when={clock.full}
        day={dayMarks(times, clock.weekday, zone)}
      />
      <p className={css.legend}>
        {MODEL_NAMES.map((name, i) => (
          <span key={name}>
            <i style={{ background: MODEL_COLOURS[i] }} /> {name}
          </span>
        ))}
        <small>{t('every.bars')}</small>
      </p>
    </section>
  )
}
