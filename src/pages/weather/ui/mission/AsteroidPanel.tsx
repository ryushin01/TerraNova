// 소행성 막기: 조각이 터진 뒤 하루 동안 먼지가 실제 바람을 타고 어디로 갈지 지도에서 맞힙니다.

import { useEffect, useMemo, useState } from 'react'
import { useQueries, useQueryClient } from '@tanstack/react-query'
import { interpolate } from '@/shared/i18n'
import type { LatLon } from '@/shared/lib'
import { pointQuery } from '../../api/queries'
import { valueAt } from '../../model/data'
import {
  DRIFT,
  GUESS_POINTS,
  SITES,
  SPACE_POINTS,
  burstTime,
  dustPath,
  finishDust,
  keepBest,
  windiness,
} from '../../model/mission'
import type { Asteroid, DustEnding } from '../../model/mission'
import { nearestCity } from '../../model/places'
import { set, useWeather } from '../../model/store'
import { coordinates, withUnit } from '../../model/units'
import { useT } from '../i18n'
import { useClock } from '../panel/clock'
import type { Way } from '../globe/live'
import { Frame, Outcome, Result, Spot, When, nearest } from './Frame'
import type { MissionProps } from './MissionPanel'
import { DUST, DUST_ENDINGS, SITE_NAMES, WORDS } from './words'
import css from './mission.module.css'

const HOUR = 3_600_000
const AMBER: Way['colour'] = [1, 0.72, 0.35]
const PALE: Way['colour'] = [0.85, 0.92, 1]

/** 그 자리를 두른 고리(size는 도) */
const circle = (at: LatLon, size: number, colour: Way['colour']): Way => ({
  points: Array.from({ length: 37 }, (_, i) => {
    const turn = (i / 36) * 2 * Math.PI
    return {
      lat: at.lat + size * Math.sin(turn),
      lon:
        at.lon + (size * Math.cos(turn)) / Math.cos((at.lat * Math.PI) / 180),
    }
  }),
  colour,
})

export function AsteroidPanel({
  run,
  hidden,
  source,
  places,
  onShow,
  onWays,
  onClose,
  onAgain,
}: MissionProps<Asteroid>) {
  const { pick } = useT()
  const client = useQueryClient()
  const place = useWeather((s) => s.place)
  const time = useWeather((s) => s.time)
  const units = useWeather((s) => s.settings.units)
  const clock = useClock()
  const [start] = useState(() => burstTime(source.meta, run, Date.now()))
  // 후보 네 곳의 예보를 읽어 바람이 가장 센 곳에서 터뜨림. 하나도 못 받으면 첫 곳
  const windiest = useQueries({
    queries: SITES[run.site].map((spot) => pointQuery(source, spot)),
    combine: (all) => {
      if (all.some((one) => one.isPending)) return undefined
      const winds = all.map((one) =>
        one.data ? windiness(one.data, start) : 0,
      )
      return SITES[run.site][winds.indexOf(Math.max(...winds))]
    },
  })
  // 한 번 정하면 그대로 둠(다시 받는 동안 비면 고른 자리까지 지워짐)
  const [site, setSite] = useState<LatLon>()
  if (!site && windiest) setSite(windiest)
  const times = useMemo(
    () => Array.from({ length: DRIFT / 3 + 1 }, (_, i) => start + i * 3 * HOUR),
    [start],
  )
  const at = nearest(times, time)
  const [state, setState] = useState<'guess' | 'working' | 'failed' | 'done'>(
    'guess',
  )
  const [result, setResult] = useState<{
    ending: DustEnding
    away: number
    points: number
    score: number
    best: number
    city?: string
  }>()
  useEffect(() => {
    if (!site) return
    set({
      time: times[0],
      playing: false,
      place: { ...site, name: SITE_NAMES[run.site] },
      layer: 'wind',
    })
    onShow(site)
    // 터지는 곳이 정해질 때 한 번만 그리로
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [times, site])
  // 표시(pin)는 맞히는 자리로 옮겨 다니므로 터지는 곳은 고리로 남김
  const ring = useMemo(() => site && circle(site, 1.4, AMBER), [site])
  useEffect(() => onWays(ring ? [ring] : []), [onWays, ring])

  const guess =
    place && site && (place.lat !== site.lat || place.lon !== site.lon)
      ? place
      : undefined

  const reveal = async () => {
    if (!guess || !site || !ring || state === 'working') return
    setState('working')
    const wind = async (spot: LatLon, when: number) => {
      const point = await client.fetchQuery(pointQuery(source, spot))
      const now = [
        valueAt(point, 'u', when),
        valueAt(point, 'v', when),
      ] as const
      if (!now.every(Number.isFinite)) throw new Error('바람이 빔')
      return now
    }
    try {
      const path = await dustPath(site, start, wind)
      const end = path[path.length - 1]
      const found = finishDust(guess, end, run)
      const near = places && nearestCity(places.cities, end)
      onWays([
        ring,
        { points: path, colour: AMBER },
        // 먼지가 닿은 곳과, 고른 곳에서 얼마나 벗어났는지
        ...[0.5, 0.9, 1.3].map((size) => circle(end, size, AMBER)),
        { points: [guess, end], colour: PALE, dashed: true },
      ])
      set({ time: start + DRIFT * HOUR })
      onShow(end)
      setResult({
        ...found,
        best: keepBest(run.mission, found.score),
        city: near && near.away < 600 ? pick(near.city.name) : undefined,
      })
      setState('done')
    } catch {
      setState('failed')
    }
  }

  return (
    <>
      <Frame
        name={pick(DUST.name)}
        hidden={hidden}
        onClose={onClose}
        action={
          state === 'done' ? (
            <button type="button" className={css.go} onClick={onAgain}>
              {pick(WORDS.fresh)}
            </button>
          ) : (
            <button
              type="button"
              className={css.go}
              disabled={!guess || state === 'working'}
              onClick={() => void reveal()}
            >
              {pick(
                state === 'working'
                  ? DUST.working
                  : guess
                    ? DUST.go
                    : DUST.need,
              )}
            </button>
          )
        }
      >
        <p>
          {interpolate(pick(DUST.brief), {
            site: pick(SITE_NAMES[run.site]),
            d: clock.full(start),
          })}
        </p>
        <p className={css.limits}>
          {interpolate(pick(DUST.hint), {
            wind: withUnit(20 / 3.6, 'speed', units),
            far: withUnit(20 * 1.5 * DRIFT, 'distance', units),
          })}
        </p>
        <When label={pick(DUST.when)} times={times} at={at} clock={clock} />
        <Spot read={Boolean(guess)}>
          {!site ? (
            <p>{pick(WORDS.reading)}</p>
          ) : state === 'failed' ? (
            <p>{pick(DUST.failed)}</p>
          ) : guess ? (
            <>
              <h3>{coordinates(guess)}</h3>
              <p>{pick(DUST.chosen)}</p>
            </>
          ) : (
            <p>{pick(DUST.pick)}</p>
          )}
        </Spot>
      </Frame>
      {result && (
        <Result
          onClose={() => setResult(undefined)}
          title={pick(DUST_ENDINGS[result.ending])}
        >
          <Outcome
            note={interpolate(
              pick(result.city ? DUST.landedNear : DUST.landed),
              {
                far: withUnit(result.away, 'distance', units),
                city: result.city ?? '',
              },
            )}
            tone={result.ending === 'far' ? 'bad' : 'good'}
            score={result.score}
            best={result.best}
            lines={[
              {
                id: 'space',
                name: DUST.space,
                grade: 'good',
                points: `${run.points}/${SPACE_POINTS.asteroid}`,
              },
              {
                id: 'guess',
                name: DUST.guessed,
                grade: 'good',
                points: `${result.points}/${GUESS_POINTS}`,
              },
            ]}
            again={DUST.see}
            onFresh={onAgain}
            onAgain={() => setResult(undefined)}
            onDone={onClose}
          />
        </Result>
      )}
    </>
  )
}
