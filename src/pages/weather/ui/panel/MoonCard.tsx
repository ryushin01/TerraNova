// 오늘 밤의 달: 해넘이부터 해돋이까지의 밤하늘을 작은 그림으로, 구름 예보와 함께.

import { useEffect, useMemo, useState } from 'react'
import { valueAt } from '../../model/data'
import type { PointForecast } from '../../model/data'
import {
  moonAltitude,
  moonAzimuth,
  moonPhase,
  moonTimes,
  sunAltitude,
} from '../../model/sky'
import type { Place } from '../../model/store'
import { compass } from '../../model/units'
import { useT } from '../i18n'
import type { MessageKey } from '../i18n'
import { Icon } from '../icons'
import { MoonShape } from './cards'
import { useClock } from './clock'
import css from './panel.module.css'

const HOUR = 3_600_000

function phaseName(lit: number, waxing: boolean): MessageKey {
  if (lit < 0.03) return 'phase.new'
  if (lit > 0.97) return 'phase.full'
  if (lit < 0.43) return waxing ? 'phase.crescentUp' : 'phase.crescentDown'
  if (lit < 0.57) return waxing ? 'phase.halfUp' : 'phase.halfDown'
  return waxing ? 'phase.gibbousUp' : 'phase.gibbousDown'
}

export function MoonCard({
  point,
  place,
  time,
}: {
  point: PointForecast
  place: Place
  time: number
}) {
  const { t, locale } = useT()
  const clock = useClock(place.zone)
  const [clear, setClear] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [moved, setShare] = useState<number>()
  const day = Math.floor(time / HOUR)
  // 지금 밤이면 이 밤, 낮이면 다가올 밤. 어두운 시각이 이어지는 동안
  const night = useMemo(() => {
    const from = day * HOUR
    const dark = Array.from(
      { length: 31 * 6 },
      (_, i) => from + i * 600_000,
    ).filter((at) => sunAltitude(place, at) < -3)
    const gap = dark.findIndex((at, i) => i > 0 && at - dark[i - 1] > 1_200_000)
    return gap > 0 ? dark.slice(0, gap) : dark
  }, [day, place])
  useEffect(() => {
    if (!playing) return
    const timer = setInterval(
      () => setShare((now = 0) => (now >= 1 ? 0 : Math.min(1, now + 0.006))),
      60,
    )
    return () => clearInterval(timer)
  }, [playing])
  if (night.length < 2)
    return (
      <section className={css.card} data-wide>
        <h3>
          <span aria-hidden="true">🌙</span> {t('moon.title')}
        </h3>
        <p>{t('sun.up')}</p>
      </section>
    )
  const best = night
    .filter((moment) => moonAltitude(place, moment) > 8)
    .reduce<number | undefined>(
      (a, b) =>
        a === undefined ||
        valueAt(point, 'cloud', b) < valueAt(point, 'cloud', a) - 5
          ? b
          : a,
      undefined,
    )
  const span = night[night.length - 1] - night[0]
  // 처음에는 달이 가장 잘 보일 시각을 보여 줌
  const share = moved ?? (best === undefined ? 0.35 : (best - night[0]) / span)
  const at = night[0] + share * span
  const high = moonAltitude(place, at)
  const way = moonAzimuth(place, at)
  const phase = moonPhase(at)
  const cloud = clear ? 0 : valueAt(point, 'cloud', at)
  const bestCloud = best === undefined ? 100 : valueAt(point, 'cloud', best)
  const day0 = moonTimes(place, night[0] - 6 * HOUR)
  return (
    <section className={css.card} data-wide>
      <h3>
        <span aria-hidden="true">🌙</span> {t('moon.title')}
      </h3>
      <div className={css.night} data-dusk={sunAltitude(place, at) > -12}>
        <span>{clock.time(at)}</span>
        <span>
          {high < 0
            ? t('moon.below')
            : t('moon.at', { d: compass(way, locale), n: Math.round(high) })}
        </span>
        {/* 동쪽에서 떠 남쪽을 지나 서쪽으로: 방위를 가로로, 높이를 세로로 */}
        <i
          style={{
            left: `${8 + (((way - 60 + 360) % 360) / 240) * 84}%`,
            bottom: `${14 + Math.min(70, Math.max(-25, high * 0.95))}%`,
          }}
        >
          <MoonShape {...phase} />
        </i>
        <b style={{ opacity: Math.min(0.94, cloud / 105) }} />
        <svg viewBox="0 0 366 40" preserveAspectRatio="none" aria-hidden="true">
          <path
            d="M0 40V22L26 16 52 21 78 12 110 20 148 15 180 22 214 13 250 21 288 15 322 22 366 14V40Z"
            fill="#04070d"
          />
        </svg>
      </div>
      <div className={css.scrub}>
        <button
          type="button"
          aria-label={t(playing ? 'moon.stop' : 'moon.play')}
          onClick={() => setPlaying(!playing)}
        >
          <Icon name={playing ? 'pause' : 'play'} size={17} />
        </button>
        <input
          type="range"
          min={0}
          max={1000}
          value={Math.round(share * 1000)}
          aria-label={t('moon.when')}
          aria-valuetext={clock.time(at)}
          onChange={(event) => {
            setPlaying(false)
            setShare(Number(event.currentTarget.value) / 1000)
          }}
        />
      </div>
      <div role="group" aria-label={t('moon.sky')} className={css.pair}>
        {[false, true].map((value) => (
          <button
            key={String(value)}
            type="button"
            aria-pressed={clear === value}
            onClick={() => setClear(value)}
          >
            {t(value ? 'moon.clear' : 'moon.cloudy')}
          </button>
        ))}
      </div>
      <p className={css.ask}>{t('moon.ask')}</p>
      <p className={css.answer}>
        {t(
          best === undefined
            ? 'moon.never'
            : bestCloud < 40
              ? 'moon.yes'
              : bestCloud < 75
                ? 'moon.maybe'
                : 'moon.no',
        )}
      </p>
      {best !== undefined && (
        <p>
          {t('moon.best', {
            t: clock.time(best),
            d: compass(moonAzimuth(place, best), locale),
            n: Math.round(bestCloud),
          })}
        </p>
      )}
      <p className={css.hint}>
        {[
          t('moon.phase', {
            name: t(phaseName(phase.lit, phase.waxing)),
            n: Math.round(phase.lit * 100),
          }),
          day0.rise && t('moon.rise', { t: clock.time(day0.rise) }),
          day0.set && t('moon.set', { t: clock.time(day0.set) }),
          t('moon.large'),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </section>
  )
}
