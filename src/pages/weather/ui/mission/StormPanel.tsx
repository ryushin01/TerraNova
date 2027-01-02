// 태양 폭풍 추적: 자기 위도를 읽어 경보를 낼 도시를 고르고, 실제 구름 예보로 오로라를 볼 자리를 찾습니다.

import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { interpolate } from '@/shared/i18n'
import { pointQuery } from '../../api/queries'
import {
  GRID_CITIES,
  SPACE_POINTS,
  WARNINGS,
  WARNING_POINTS,
  finishStorm,
  isAtRisk,
  keepBest,
  magneticLatitude,
  missionTimes,
  ovalOf,
  watchAt,
} from '../../model/mission'
import type { Storm, StormEnding, Watch } from '../../model/mission'
import { set, useWeather } from '../../model/store'
import { coordinates } from '../../model/units'
import { useT } from '../i18n'
import { useClock } from '../panel/clock'
import { Frame, Lines, Outcome, Result, Spot, When, nearest } from './Frame'
import type { Line } from './Frame'
import type { MissionProps } from './MissionPanel'
import {
  DAY,
  NIGHT,
  STORM,
  STORM_ENDINGS,
  TWILIGHT,
  WATCHES,
  WORDS,
} from './words'
import css from './mission.module.css'

export function StormPanel({
  run,
  hidden,
  source,
  places,
  onShow,
  onClose,
  onAgain,
}: MissionProps<Storm>) {
  const { pick } = useT()
  const place = useWeather((s) => s.place)
  const time = useWeather((s) => s.time)
  const clock = useClock()
  const [times] = useState(() => missionTimes(source.meta, run, Date.now()))
  const at = nearest(times, time)
  const [warned, setWarned] = useState<readonly string[]>([])
  const [result, setResult] = useState<{
    ending: StormEnding
    score: number
    best: number
    right: number
    watches: readonly Watch[]
  }>()
  useEffect(() => {
    set({ time: times[0], playing: false, place: undefined, layer: 'cloud' })
  }, [times])
  const cities = useMemo(
    () =>
      GRID_CITIES.flatMap(
        (name) => places?.cities.find((city) => city.name.en === name) ?? [],
      ),
    [places],
  )
  const { data: point, isError } = useQuery({
    ...pointQuery(source, place ?? { lat: 0, lon: 0 }),
    enabled: Boolean(place),
  })
  const watches = place && point ? watchAt(point, place, at, run) : undefined
  const chosen = cities.filter((city) => warned.includes(city.name.en))
  const lines = (list: readonly Watch[], points: boolean): Line[] =>
    list.map((one) => ({
      id: one.id,
      name: WATCHES[one.id],
      value:
        one.id === 'dark'
          ? pick(one.value > 0 ? DAY : one.value > -12 ? TWILIGHT : NIGHT)
          : one.id === 'clear'
            ? `${Math.round(one.value)}%`
            : `${one.value.toFixed(0)}°`,
      grade: one.grade,
      says: one.grade === 'bad' ? STORM.no : undefined,
      points: points ? `${one.points}/${one.of}` : undefined,
    }))

  const send = () => {
    if (!watches) return
    const { ending, score, right } = finishStorm(chosen, watches, run)
    setResult({
      ending,
      score,
      right,
      best: keepBest(run.mission, score),
      watches,
    })
  }
  const left = WARNINGS - chosen.length

  return (
    <>
      <Frame
        name={pick(STORM.name)}
        hidden={hidden}
        onClose={onClose}
        action={
          <button
            type="button"
            className={css.go}
            disabled={!watches || left > 0}
            onClick={send}
          >
            {left > 0
              ? interpolate(pick(STORM.left), { n: left })
              : pick(watches ? STORM.go : STORM.needSpot)}
          </button>
        }
      >
        {/* 경보를 다 고르면 안내를 치워 읽은 값이 보이게 */}
        {left > 0 && <p>{interpolate(pick(STORM.brief), { kp: run.kp })}</p>}
        <div
          role="group"
          aria-label={pick(STORM.cities)}
          className={css.cities}
        >
          <h3>{pick(STORM.cities)}</h3>
          {cities.map((city) => {
            const on = warned.includes(city.name.en)
            return (
              <button
                key={city.name.en}
                type="button"
                aria-pressed={on}
                disabled={!on && left === 0}
                onClick={() => {
                  // 고른 도시가 고리의 어느 쪽인지 보이게 지구를 돌림
                  if (!on) onShow(city)
                  setWarned(
                    on
                      ? warned.filter((name) => name !== city.name.en)
                      : [...warned, city.name.en],
                  )
                }}
              >
                {pick(city.name)}
              </button>
            )
          })}
        </div>
        <When label={pick(STORM.when)} times={times} at={at} clock={clock} />
        <Spot read={Boolean(watches)}>
          {!place ? (
            <p>{pick(STORM.pick)}</p>
          ) : isError ? (
            <p>{pick(WORDS.failed)}</p>
          ) : !watches ? (
            <p>{pick(WORDS.reading)}</p>
          ) : (
            <>
              <h3>{place.name ? pick(place.name) : coordinates(place)}</h3>
              <Lines lines={lines(watches, false)} />
            </>
          )}
        </Spot>
      </Frame>
      {result && (
        <Result
          onClose={() => setResult(undefined)}
          title={pick(STORM_ENDINGS[result.ending].title)}
        >
          <Outcome
            note={pick(STORM_ENDINGS[result.ending].note)}
            tone={result.ending === 'dark' ? 'bad' : 'good'}
            score={result.score}
            best={result.best}
            lines={[
              {
                id: 'space',
                name: STORM.space,
                grade: 'good',
                points: `${run.points}/${SPACE_POINTS.storm}`,
              },
              {
                id: 'warned',
                name: STORM.warned,
                grade: 'good',
                points: `${result.right * WARNING_POINTS}/${WARNINGS * WARNING_POINTS}`,
              },
              ...lines(result.watches, true),
            ]}
            again={STORM.again}
            onFresh={onAgain}
            onAgain={() => setResult(undefined)}
            onDone={onClose}
          />
          {/* 배울 거리: 도시마다의 자기 위도 */}
          <details className={css.why}>
            <summary>{pick(STORM.why)}</summary>
            <p>{interpolate(pick(STORM.whyNote), { n: ovalOf(run.kp) })}</p>
            <Lines
              lines={[...cities]
                .sort(
                  (a, b) =>
                    Math.abs(magneticLatitude(b)) -
                    Math.abs(magneticLatitude(a)),
                )
                .map((city) => ({
                  id: city.name.en,
                  name: city.name,
                  value: `${Math.abs(magneticLatitude(city)).toFixed(0)}°`,
                  grade: isAtRisk(city, run) ? 'bad' : 'good',
                }))}
            />
          </details>
        </Result>
      )}
    </>
  )
}
