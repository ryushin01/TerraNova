// 아래쪽 시간 막대: 열흘 예보를 재생하고, 끌거나 키보드로 시각을 고릅니다.

import { useEffect, useMemo, useRef } from 'react'
import { numberLocale } from '@/shared/i18n'
import {
  MODEL_NAMES,
  between,
  endOf,
  framesFor,
  hoursAt,
  startOf,
} from '../model/data'
import type { Meta, ModelFrames } from '../model/data'
import { layerById } from '../model/layers'
import { SPEEDS, nowStep, set, useWeather } from '../model/store'
import { useT } from './i18n'
import { dayName } from './panel/clock'
import { Icon } from './icons'
import css from './weather.module.css'

const HOUR = 3_600_000
/** 1배일 때 1초에 지나가는 예보 시간 */
const PACE = 3

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value))

export function Timeline({
  meta,
  chosen,
}: {
  meta: Meta
  chosen?: ModelFrames
}) {
  const { t, locale } = useT()
  const time = useWeather((s) => s.time)
  const playing = useWeather((s) => s.playing)
  const speed = useWeather((s) => s.speed)
  const line = useRef<HTMLDivElement>(null)
  const start = startOf(meta)
  const end = endOf(meta)
  const language = numberLocale(locale)

  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    let frame = requestAnimationFrame(function run(now) {
      frame = requestAnimationFrame(run)
      const passed = Math.min(0.1, (now - last) / 1000) * speed * PACE * HOUR
      last = now
      const next = useWeather.getState().time + passed
      // 끝까지 가면 처음으로 돌아가 이어 재생
      set({ time: next > end ? start : next })
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, speed, start, end])

  // 하루의 시작(보는 사람의 시간대)마다 굵은 줄과 요일
  const days = useMemo(() => {
    const list: number[] = []
    const day = new Date(start)
    day.setHours(0, 0, 0, 0)
    for (; day.getTime() <= end; day.setDate(day.getDate() + 1))
      list.push(day.getTime())
    return list
  }, [start, end])
  const share = (at: number) => clamp((at - start) / (end - start), 0, 1)
  const label = `${dayName(time, locale)}, ${new Date(time).toLocaleTimeString(
    language,
    { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
  )}`
  const zone = new Intl.DateTimeFormat(language, {
    timeZoneName: 'shortOffset',
  })
    .formatToParts(new Date(time))
    .find((part) => part.type === 'timeZoneName')?.value
  const hours = hoursAt(meta, time)
  const { share: mixed } = between(meta.steps, hours)
  // 고른 모델이 계산하지 않는 층이면 실제로 보이는 그림의 모델을 적음
  const shown = useWeather((s) => layerById(s.layer).source)
  const name =
    MODEL_NAMES[framesFor(meta, chosen, shown ?? 'temp', hours).model]
  const run = new Date(start).toLocaleString(language, {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  })
  const now = Date.now()

  const press = useRef<{ x: number; time: number; moved: boolean }>(undefined)
  /** 휴대폰에서는 줄이 화면보다 길고 손잡이가 가운데에 머물러, 줄을 밀어 고름 */
  const isLong = () => (line.current?.offsetWidth ?? 0) > window.innerWidth
  const jump = (clientX: number) => {
    const box = line.current?.getBoundingClientRect()
    if (!box) return
    const at = clamp((clientX - box.left) / box.width, 0, 1)
    set({ time: start + at * (end - start), playing: false })
  }
  // 눈금은 재생 중에도 그대로라 다시 만들지 않음
  const ticks = useMemo(() => {
    const at = (when: number) =>
      `${clamp((when - start) / (end - start), 0, 1) * 100}%`
    return (
      <>
        {meta.steps.map((step) => (
          <i key={step} style={{ left: at(start + step * HOUR) }} />
        ))}
        {days.map((day) => (
          <span key={day} data-first={day < start} style={{ left: at(day) }}>
            {dayName(day, locale)}
          </span>
        ))}
      </>
    )
  }, [meta, days, start, end, locale])
  return (
    <section className={css.time} aria-label={t('time.slider')} data-ui>
      <button
        type="button"
        className={css.play}
        aria-label={t(playing ? 'time.pause' : 'time.play')}
        onClick={() => set({ playing: !playing })}
      >
        <Icon name={playing ? 'pause' : 'play'} size={18} />
      </button>
      <p className={css.when}>
        <b>
          {label} <span>{zone}</span>
        </b>
        <small>
          {name} · {t('time.step', { n: Math.round(hours) })} ·{' '}
          {t(mixed === 0 || mixed === 1 ? 'time.exact' : 'time.blend')} ·{' '}
          {t('time.run', { d: `${run} UTC` })}
        </small>
      </p>
      <div className={css.pace}>
        <button
          type="button"
          onClick={() =>
            set({ time: clamp(nowStep(meta), start, end), playing: false })
          }
        >
          {t('time.now')}
        </button>
        <button
          type="button"
          aria-label={t('time.speed', { n: speed })}
          onClick={() =>
            set({ speed: SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] })
          }
        >
          {speed}×
        </button>
      </div>
      <div className={css.track}>
        <div
          ref={line}
          style={{ '--at': share(time) }}
          role="slider"
          tabIndex={0}
          className={css.line}
          aria-label={t('time.slider')}
          aria-valuemin={0}
          aria-valuemax={Math.round((end - start) / HOUR)}
          aria-valuenow={Math.round(hours)}
          aria-valuetext={label}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId)
            press.current = { x: event.clientX, time, moved: false }
            if (!isLong()) jump(event.clientX)
          }}
          onPointerMove={(event) => {
            const from = press.current
            if (
              !from ||
              !event.currentTarget.hasPointerCapture(event.pointerId)
            )
              return
            if (!isLong()) return jump(event.clientX)
            const gone = event.clientX - from.x
            if (Math.abs(gone) > 4) from.moved = true
            if (from.moved)
              set({
                time: clamp(
                  from.time -
                    (gone / event.currentTarget.offsetWidth) * (end - start),
                  start,
                  end,
                ),
                playing: false,
              })
          }}
          onPointerUp={(event) => {
            // 밀지 않고 누르기만 했으면 그 시각으로
            if (isLong() && press.current && !press.current.moved)
              jump(event.clientX)
            press.current = undefined
          }}
          onKeyDown={(event) => {
            const step = {
              ArrowRight: 3,
              ArrowUp: 3,
              ArrowLeft: -3,
              ArrowDown: -3,
              PageUp: 24,
              PageDown: -24,
            }[event.key]
            const next =
              event.key === 'Home'
                ? start
                : event.key === 'End'
                  ? end
                  : step === undefined
                    ? undefined
                    : time + step * HOUR
            if (next === undefined) return
            event.preventDefault()
            set({ time: clamp(next, start, end), playing: false })
          }}
        >
          {ticks}
          {now > start && now < end && (
            <em style={{ left: `${share(now) * 100}%` }} />
          )}
          <b style={{ left: `${share(time) * 100}%` }} />
        </div>
      </div>
    </section>
  )
}
