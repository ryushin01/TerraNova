// 귀환선 구조: 우주 지도에서 넘어온 배가 내릴 바다와 시각을 실제 예보로 고릅니다.

import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { interpolate } from '@/shared/i18n'
import { pointQuery } from '../../api/queries'
import { layerById } from '../../model/layers'
import {
  SPACE_POINTS,
  WAYS,
  finish,
  judge,
  keepBest,
  missionTimes,
} from '../../model/mission'
import type { Check, Ending, Rescue } from '../../model/mission'
import { nearestCity } from '../../model/places'
import { set, useWeather } from '../../model/store'
import { coordinates, withUnit } from '../../model/units'
import { useT } from '../i18n'
import { useClock } from '../panel/clock'
import { Frame, Lines, Outcome, Result, Spot, When, nearest } from './Frame'
import type { Line } from './Frame'
import type { MissionProps } from './MissionPanel'
import { CHECKS, DARK, DAY, ENDINGS, NIGHT, WORDS } from './words'
import css from './mission.module.css'
import page from '../weather.module.css'

/** 낙하산이 펴지고 물에 닿기까지(ms). mission.module.css의 움직임과 같은 길이 */
const FALL = 3200

export function RescuePanel({
  run,
  hidden,
  source,
  places,
  onFall,
  onClose,
  onAgain,
}: MissionProps<Rescue>) {
  const { pick } = useT()
  const place = useWeather((s) => s.place)
  const time = useWeather((s) => s.time)
  const layer = useWeather((s) => s.layer)
  const units = useWeather((s) => s.settings.units)
  const clock = useClock()
  const [times] = useState(() => missionTimes(source.meta, run, Date.now()))
  const [falling, setFalling] = useState(false)
  const [result, setResult] = useState<{
    ending: Ending
    score: number
    best: number
    checks: readonly Check[]
  }>()
  const limit = WAYS[run.way]
  const at = nearest(times, time)
  useEffect(() => {
    set({ time: times[0], playing: false, place: undefined, layer: 'wind' })
  }, [times])

  const { data: point, isError } = useQuery({
    ...pointQuery(source, place ?? { lat: 0, lon: 0 }),
    enabled: Boolean(place),
  })
  const away = useMemo(
    () => (place && places && nearestCity(places.cities, place)?.away) ?? 9999,
    [place, places],
  )
  const landing =
    place && point ? judge(point, place, at, run, away) : undefined
  const ready = landing && !landing.barred

  const read = ({ id, value }: Check) =>
    id === 'wind'
      ? withUnit(value, 'speed', units)
      : id === 'wave'
        ? withUnit(value, 'wave', units)
        : id === 'sky'
          ? withUnit(value, 'rain', units)
          : id === 'light'
            ? pick(value > 0 ? DAY : NIGHT)
            : withUnit(value, 'distance', units)
  const lines = (checks: readonly Check[], points: boolean): Line[] =>
    checks.map((check) => ({
      id: check.id,
      name: CHECKS[check.id],
      value: read(check),
      grade: check.grade,
      says: check.id === 'light' && check.grade === 'bad' ? DARK : undefined,
      points: points ? `${check.points}/${check.of}` : undefined,
    }))

  const land = () => {
    if (!landing || falling) return
    setFalling(true)
    onFall(true)
    const quick = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setTimeout(
      () => {
        const { ending, score } = finish(landing, run)
        setResult({
          ending,
          score,
          best: keepBest(run.mission, score),
          checks: landing.checks,
        })
        setFalling(false)
        onFall(false)
      },
      quick ? 300 : FALL,
    )
  }

  return (
    <>
      <Frame
        name={pick(WORDS.rescue)}
        hidden={hidden}
        onClose={onClose}
        action={
          <button
            type="button"
            className={css.go}
            disabled={!ready || falling}
            onClick={land}
          >
            {pick(falling ? WORDS.falling : WORDS.go)}
          </button>
        }
      >
        {/* 자리를 고르면 읽은 값이 바로 보이게 안내를 치움 */}
        {!place && <p>{pick(WORDS.brief)}</p>}
        <p className={css.limits}>
          {interpolate(pick(WORDS.limits), {
            wind: withUnit(limit.wind, 'speed', units),
            wave: withUnit(limit.wave, 'wave', units),
            lat: limit.lat,
          })}
        </p>
        <div role="group" aria-label={pick(WORDS.show)} className={page.models}>
          {(['wind', 'wave', 'rain'] as const).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={layer === id}
              onClick={() => set({ layer: id })}
            >
              {pick(layerById(id).name)}
            </button>
          ))}
        </div>
        <When label={pick(WORDS.when)} times={times} at={at} clock={clock} />
        <Spot read={Boolean(landing)}>
          {!place ? (
            <p>{pick(WORDS.pick)}</p>
          ) : isError ? (
            <p>{pick(WORDS.failed)}</p>
          ) : !landing ? (
            <p>{pick(WORDS.reading)}</p>
          ) : (
            <>
              <h3>{coordinates(place)}</h3>
              {landing.barred ? (
                <p>{pick(WORDS[landing.barred])}</p>
              ) : (
                <Lines lines={lines(landing.checks, false)} />
              )}
            </>
          )}
        </Spot>
      </Frame>
      {result && (
        <Result
          onClose={() => setResult(undefined)}
          title={pick(ENDINGS[result.ending].title)}
        >
          <Outcome
            note={pick(ENDINGS[result.ending].note)}
            tone={result.ending === 'lost' ? 'bad' : 'good'}
            score={result.score}
            best={result.best}
            lines={[
              {
                id: 'space',
                name: WORDS.space,
                grade: 'good',
                points: `${run.points}/${SPACE_POINTS.rescue}`,
              },
              ...lines(result.checks, true),
            ]}
            again={WORDS.again}
            onFresh={onAgain}
            onAgain={() => setResult(undefined)}
            onDone={onClose}
          />
        </Result>
      )}
    </>
  )
}
