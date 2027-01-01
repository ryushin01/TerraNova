// 바다 탭: 물 온도, 파도와 파도타기 어림, 이레의 파도, 물때.

import type { Source } from '../../api/load'
import { valueAt } from '../../model/data'
import type { PointForecast } from '../../model/data'
import { dayKey } from '../../model/forecast'
import { usePanelTime, useWeather } from '../../model/store'
import { breaker, shoreFacing, stars, windSide } from '../../model/surf'
import {
  compass,
  degrees,
  reading,
  windFrom,
  withUnit,
} from '../../model/units'
import { useT } from '../i18n'
import { distanceKm } from '@/shared/lib'
import type { LatLon } from '@/shared/lib'
import { Tides } from './Tides'
import { useClock } from './clock'
import type { Tide } from './useTide'
import css from './panel.module.css'

/** 그 시각의 파도: 너울이 있으면 너울로, 없으면 전체 파도로 파도타기를 셈 */
function wavesAt(point: PointForecast, time: number, facing?: number) {
  const now = (name: string) => valueAt(point, name, time)
  const wind = Math.hypot(now('u'), now('v'))
  const blowing = windFrom(now('u'), now('v'))
  const [height, period, from] = Number.isFinite(now('swell'))
    ? [now('swell'), now('swellperiod'), now('swellfrom')]
    : [now('wave'), now('period'), now('from')]
  const side = facing === undefined ? undefined : windSide(blowing, facing)
  const breaking =
    facing === undefined || !Number.isFinite(height)
      ? undefined
      : breaker(height, period, from, facing)
  return {
    wave: now('wave'),
    period: now('period'),
    from: now('from'),
    windsea: now('windsea'),
    swell: { height, period, from },
    wind,
    side,
    breaking,
    score:
      side === undefined || breaking === undefined
        ? undefined
        : stars(breaking, period, wind, side),
  }
}

function Stars({ count }: { count: number }) {
  const { t } = useT()
  return (
    <span
      className={css.stars}
      role="img"
      aria-label={t('surf.stars', { n: count })}
    >
      {Array.from({ length: 5 }, (_, i) => (
        <i key={i} data-on={i < count} aria-hidden="true">
          ★
        </i>
      ))}
    </span>
  )
}

export function SeaTab({
  source,
  point,
  place,
  tide,
}: {
  source: Source
  point: PointForecast
  place: LatLon & { zone?: string }
  tide?: Tide
}) {
  const { t, locale } = useT()
  const units = useWeather((s) => s.settings.units)
  const time = usePanelTime()
  const clock = useClock(place.zone)
  const sea = valueAt(point, 'sea', time)
  const gap = valueAt(point, 'seadiff', time)
  // 바다 한가운데(둘레가 모두 물)면 해안이 없어 파도타기를 셈하지 않음
  const facing = point.sea && shoreFacing(place, point.sea.around)
  const now = wavesAt(point, time, facing)
  const size = (value: number) =>
    `${reading(value, 'tide', units)} ${units === 'us' ? 'ft' : 'm'}`
  const days = new Map<string, number[]>()
  for (const at of point.series.wave?.time ?? []) {
    const key = dayKey(at, place.zone)
    if (key >= dayKey(time, place.zone))
      days.set(key, [...(days.get(key) ?? []), at])
  }
  const away = point.sea ? distanceKm(place, point.sea.at) : 0
  return (
    <>
      {Number.isFinite(sea) && (
        <section className={css.card} data-wide data-split>
          <div>
            <h3>{t('sea.temp')}</h3>
            <strong>
              {units === 'us' ? degrees(sea, units) : `${sea.toFixed(1)}°`}
            </strong>
          </div>
          <p>
            {Math.abs(gap) < 0.5
              ? t('sea.normal')
              : t(gap > 0 ? 'sea.warmer' : 'sea.colder', {
                  n: Math.abs(units === 'us' ? gap * 1.8 : gap).toFixed(1),
                })}
            <small>
              {t('sea.dated', {
                d: clock.date(Date.parse(source.meta.sea ?? '')),
              })}
            </small>
          </p>
        </section>
      )}
      <section className={css.card} data-wide>
        <header className={css.cardHead}>
          <h3>{t('surf.title')}</h3>
          {facing !== undefined && (
            <small>
              {t('surf.facing', {
                d: compass(facing, locale),
                n: Math.round(facing),
              })}
            </small>
          )}
        </header>
        <div className={css.surf}>
          <div>
            <strong>{size(now.wave)}</strong>
            <p>
              {t('surf.from', {
                s: Math.round(now.period),
                d: compass(now.from, locale),
              })}
              {Number.isFinite(now.windsea) && (
                <small>
                  {t('surf.parts', {
                    a: size(now.swell.height),
                    s: Math.round(now.swell.period),
                    d: compass(now.swell.from, locale),
                    b: size(now.windsea),
                  })}
                </small>
              )}
            </p>
          </div>
          {now.score !== undefined &&
            now.breaking !== undefined &&
            now.side && (
              <div>
                <Stars count={now.score} />
                <p>
                  {now.breaking < 0.1
                    ? t('surf.sheltered')
                    : t('surf.breaking', { h: size(now.breaking) })}
                  <small>
                    {withUnit(now.wind, 'speed', units)} ·{' '}
                    {t(`surf.${now.side}`)}
                  </small>
                </p>
              </div>
            )}
        </div>
      </section>
      <section className={css.card} data-wide>
        <h3>{t('surf.week')}</h3>
        <ul className={css.surfDays}>
          {[...days].slice(0, 7).map(([key, times], i) => {
            const all = times.map((at) => ({
              at,
              ...wavesAt(point, at, facing),
            }))
            const heights = all.map((one) => one.wave).filter(Number.isFinite)
            if (!heights.length) return null
            const best = all.reduce((a, b) =>
              (b.score ?? 0) > (a.score ?? 0) ? b : a,
            )
            return (
              <li key={key}>
                <b>
                  {i
                    ? clock.day(times[Math.floor(times.length / 2)])
                    : t('day.today')}
                </b>
                <span>
                  {size(Math.min(...heights))}–{size(Math.max(...heights))}
                  <small>
                    {t('surf.upto', {
                      s: Math.round(Math.max(...all.map((one) => one.period))),
                    })}
                  </small>
                </span>
                {best.score !== undefined && (
                  <span>
                    <Stars count={best.score} />
                    <small>
                      {best.score > 0 &&
                        t('surf.best', { t: clock.time(best.at) })}
                    </small>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      </section>
      <p className={css.hint}>
        {away > 3 && `${t('surf.away', { n: away.toFixed(1) })} `}
        {t('surf.note')}
      </p>
      {tide && <Tides tide={tide} zone={place.zone} />}
    </>
  )
}
