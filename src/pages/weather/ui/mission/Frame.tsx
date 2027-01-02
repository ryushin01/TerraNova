// 미션들이 함께 쓰는 창의 틀과 결과 창.

import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { interpolate } from '@/shared/i18n'
import type { Text } from '../../model/text'
import type { Grade } from '../../model/mission'
import { set } from '../../model/store'
import { useT } from '../i18n'
import { Icon } from '../icons'
import type { Clock } from '../panel/clock'
import { useSheet } from '../useSheet'
import { GRADES, WORDS } from './words'
import css from './mission.module.css'
import page from '../weather.module.css'

/** 왼쪽 창(휴대폰은 아래에서 올라옴). hidden이면 층 창에 자리를 비켜 줌 */
export function Frame({
  name,
  hidden,
  onClose,
  action,
  children,
}: {
  name: string
  hidden: boolean
  onClose: () => void
  /** 맨 아래에 붙박는 단추 */
  action: ReactNode
  children: ReactNode
}) {
  const { t, pick } = useT()
  const sheet = useSheet(onClose, 50)
  return (
    <section
      className={`${page.panel} ${css.panel}`}
      style={sheet.style}
      data-pulling={sheet.pulling}
      data-aside={hidden}
      aria-label={name}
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
          <h2>{name}</h2>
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
      <div className={css.body}>{children}</div>
      <footer className={css.foot}>{action}</footer>
    </section>
  )
}

/** 고른 자리를 읽은 값. 값이 나오면 창 안에서 그곳까지 내려 줌(휴대폰에서는 접힌 아래에 있음) */
export function Spot({
  read,
  children,
}: {
  read: boolean
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (read) box.current?.scrollIntoView({ block: 'nearest' })
  }, [read])
  return (
    <div ref={box} className={css.spot} aria-live="polite">
      {children}
    </div>
  )
}

/** 미션이 이어지는 열두 시간 안에서 시각을 고르는 막대 */
export function When({
  label,
  times,
  at,
  clock,
}: {
  label: string
  times: readonly number[]
  at: number
  clock: Clock
}) {
  return (
    <label className={css.when}>
      <span>{label}</span>
      <output>{clock.full(at)}</output>
      <input
        type="range"
        // output도 이름표를 받는 요소라 label만으로는 이 칸에 이름이 붙지 않음
        aria-label={label}
        min={0}
        max={times.length - 1}
        value={times.indexOf(at)}
        aria-valuetext={clock.full(at)}
        onChange={(event) =>
          set({
            time: times[Number(event.currentTarget.value)],
            playing: false,
          })
        }
      />
    </label>
  )
}
/** 시간 막대를 창 밖으로 옮겨도 미션의 시각은 가까운 쪽 끝으로 */
export const nearest = (times: readonly number[], time: number) =>
  times.reduce((a, b) => (Math.abs(b - time) < Math.abs(a - time) ? b : a))

export interface Line {
  id: string
  name: Text
  value?: string
  grade: Grade
  /** 등급을 달리 적을 말 */
  says?: Text
  points?: string
}
export function Lines({ lines }: { lines: readonly Line[] }) {
  const { pick } = useT()
  return (
    <dl className={css.checks}>
      {lines.map((line) => (
        <div key={line.id} data-grade={line.grade}>
          <dt>{pick(line.name)}</dt>
          <dd>
            {line.value}
            {line.value && <em>{pick(line.says ?? GRADES[line.grade])}</em>}
            {line.points && <b>{line.points}</b>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** 결과 창의 점수와 단추 셋 */
export function Outcome({
  note,
  tone,
  score,
  best,
  lines,
  again,
  onFresh,
  onAgain,
  onDone,
}: {
  note: string
  tone: 'good' | 'bad'
  score: number
  best: number
  lines: readonly Line[]
  again: Text
  onFresh: () => void
  onAgain: () => void
  onDone: () => void
}) {
  const { pick } = useT()
  return (
    <>
      <p>{note}</p>
      <p className={css.score} data-tone={tone}>
        <span>{pick(WORDS.score)}</span>
        <strong>{score}</strong>
        <small>{interpolate(pick(WORDS.best), { n: best })}</small>
      </p>
      <Lines lines={lines} />
      <div className={css.buttons}>
        <button type="button" className={css.go} onClick={onFresh}>
          {pick(WORDS.fresh)}
        </button>
        <button type="button" onClick={onAgain}>
          {pick(again)}
        </button>
        <button type="button" onClick={onDone}>
          {pick(WORDS.done)}
        </button>
      </div>
    </>
  )
}

/** 결과 창. 네이티브 dialog라 초점 가두기와 Escape를 브라우저가 맡음 */
export function Result({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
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
