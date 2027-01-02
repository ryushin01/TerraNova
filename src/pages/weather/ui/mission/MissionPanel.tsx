// 미션 창: 우주 지도에서 넘어온 귀환선이 내릴 바다와 시각을 실제 예보로 고르고, 결과를 보입니다.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { interpolate } from '@/shared/i18n'
import { pointQuery } from '../../api/queries'
import type { Source } from '../../api/load'
import {
  WAYS,
  finish,
  judge,
  keepBest,
  landingTimes,
} from '../../model/mission'
import type { Check, Run } from '../../model/mission'
import { nearestCity } from '../../model/places'
import type { Places } from '../../model/places'
import { set, useWeather } from '../../model/store'
import { coordinates, withUnit } from '../../model/units'
import { layerById } from '../../model/layers'
import { useT } from '../i18n'
import { Icon } from '../icons'
import { useClock } from '../panel/clock'
import { useSheet } from '../useSheet'
import { CHECKS, DARK, DAY, ENDINGS, GRADES, NIGHT, WORDS } from './words'
import css from './mission.module.css'
import page from '../weather.module.css'

/** 낙하산이 펴지고 물에 닿기까지(ms). mission.module.css의 움직임과 같은 길이 */
const FALL = 3200

export function MissionPanel({
  run,
  hidden,
  source,
  places,
  onFall,
  onClose,
  onAgain,
}: {
  run: Run
  /** 층 창을 여는 동안 비켜 둠(고른 것은 그대로) */
  hidden: boolean
  source: Source
  places?: Places
  /** 내리기 시작함: 지구본이 그 자리로 다가가고 귀환선을 그림. 끝나면 false */
  onFall: (falling: boolean) => void
  onClose: () => void
  /** 우주 지도에서 새로 시작 */
  onAgain: () => void
}) {
  const { t, pick } = useT()
  const place = useWeather((s) => s.place)
  const time = useWeather((s) => s.time)
  const layer = useWeather((s) => s.layer)
  const units = useWeather((s) => s.settings.units)
  const clock = useClock()
  const sheet = useSheet(onClose, 50)
  const [times] = useState(() => landingTimes(source.meta, run, Date.now()))
  const [falling, setFalling] = useState(false)
  const [result, setResult] = useState<{
    ending: keyof typeof ENDINGS
    score: number
    best: number
    checks: readonly Check[]
  }>()
  const limit = WAYS[run.way]
  // 시간 막대를 창 밖으로 옮겨도 내리는 시각은 가까운 쪽 끝으로
  const at = times.reduce((a, b) =>
    Math.abs(b - time) < Math.abs(a - time) ? b : a,
  )
  const index = times.indexOf(at)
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
  const rows = (checks: readonly Check[], points: boolean) =>
    checks.map((check) => (
      <div key={check.id} data-grade={check.grade}>
        <dt>{pick(CHECKS[check.id])}</dt>
        <dd>
          {read(check)}
          <em>
            {pick(
              check.id === 'light' && check.grade === 'bad'
                ? DARK
                : GRADES[check.grade],
            )}
          </em>
          {points && (
            <b>
              {check.points}/{check.of}
            </b>
          )}
        </dd>
      </div>
    ))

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
      <section
        className={`${page.panel} ${css.panel}`}
        style={sheet.style}
        data-pulling={sheet.pulling}
        data-aside={hidden}
        aria-label={pick(WORDS.rescue)}
        data-ui
      >
        <button
          type="button"
          className={page.grip}
          aria-label={t(sheet.tall ? 'sheet.small' : 'sheet.tall')}
          {...sheet.grip}
        />
        <header>
          <div>
            <small>{pick(WORDS.kicker)}</small>
            <h2>{pick(WORDS.rescue)}</h2>
          </div>
          <button
            type="button"
            className={page.bare}
            aria-label={pick(WORDS.quit)}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>
        <div className={css.body}>
          {/* 자리를 고르면 읽은 값이 바로 보이게 안내를 치움 */}
          {!place && <p>{pick(WORDS.brief)}</p>}
          <p className={css.limits}>
            {interpolate(pick(WORDS.limits), {
              wind: withUnit(limit.wind, 'speed', units),
              wave: withUnit(limit.wave, 'wave', units),
              lat: limit.lat,
            })}
          </p>
          <div
            role="group"
            aria-label={pick(WORDS.show)}
            className={page.models}
          >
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
          <label className={css.when}>
            <span>{pick(WORDS.when)}</span>
            <output>{clock.full(at)}</output>
            <input
              type="range"
              // output도 이름표를 받는 요소라 label만으로는 이 칸에 이름이 붙지 않음
              aria-label={pick(WORDS.when)}
              min={0}
              max={times.length - 1}
              value={index}
              aria-valuetext={clock.full(at)}
              onChange={(event) =>
                set({
                  time: times[Number(event.currentTarget.value)],
                  playing: false,
                })
              }
            />
          </label>
          <div className={css.spot} aria-live="polite">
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
                  <dl className={css.checks}>{rows(landing.checks, false)}</dl>
                )}
              </>
            )}
          </div>
        </div>
        <footer className={css.foot}>
          <button
            type="button"
            className={css.go}
            disabled={!ready || falling}
            onClick={land}
          >
            {pick(falling ? WORDS.falling : WORDS.go)}
          </button>
        </footer>
      </section>
      {result && (
        <Result
          onClose={() => setResult(undefined)}
          title={pick(ENDINGS[result.ending].title)}
        >
          <p>{pick(ENDINGS[result.ending].note)}</p>
          <p className={css.score} data-ending={result.ending}>
            <span>{pick(WORDS.score)}</span>
            <strong>{result.score}</strong>
            <small>{interpolate(pick(WORDS.best), { n: result.best })}</small>
          </p>
          <dl className={css.checks}>
            <div data-grade="good">
              <dt>{pick(WORDS.space)}</dt>
              <dd>
                <b>{run.points}/30</b>
              </dd>
            </div>
            {rows(result.checks, true)}
          </dl>
          <div className={css.buttons}>
            <button type="button" className={css.go} onClick={onAgain}>
              {pick(WORDS.fresh)}
            </button>
            <button type="button" onClick={() => setResult(undefined)}>
              {pick(WORDS.again)}
            </button>
            <button type="button" onClick={onClose}>
              {pick(WORDS.done)}
            </button>
          </div>
        </Result>
      )}
    </>
  )
}

/** 결과 창. 네이티브 dialog라 초점 가두기와 Escape를 브라우저가 맡음 */
function Result({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className={css.result}
      aria-labelledby="mission-result"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      data-ui
    >
      <h2 id="mission-result">{title}</h2>
      {children}
    </dialog>
  )
}

/** 낙하산 셋에 매달려 내려오는 귀환선. 고른 자리의 표시 위에 그림 */
export function Capsule() {
  return (
    <svg className={css.capsule} viewBox="0 0 120 170" aria-hidden="true">
      <g fill="none" stroke="rgb(233 241 255 / 70%)" strokeWidth="1">
        <path d="M22 48 60 126M60 42v84M98 48 60 126M8 46l52 80M112 46l-52 80" />
      </g>
      <g stroke="#1b0d06" strokeWidth="1">
        <path
          d="M2 48a22 22 0 0 1 42 0c-7-4-14-4-21 0-7-4-14-4-21 0Z"
          fill="#ff8a4c"
        />
        <path
          d="M76 48a22 22 0 0 1 42 0c-7-4-14-4-21 0-7-4-14-4-21 0Z"
          fill="#ff8a4c"
        />
        <path
          d="M34 42a26 26 0 0 1 52 0c-8-5-17-5-26 0-9-5-18-5-26 0Z"
          fill="#fff1de"
        />
      </g>
      <path
        d="M50 126h20l10 24a20 6 0 0 1-40 0Z"
        fill="#d9e3f2"
        stroke="#0b1322"
      />
      <path d="M40 150a20 6 0 0 0 40 0l-2 7a18 5 0 0 1-36 0Z" fill="#6d4630" />
      <circle cx="60" cy="138" r="4" fill="#123a63" stroke="#8fcbff" />
    </svg>
  )
}
