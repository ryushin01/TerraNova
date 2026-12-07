// 지구 상태 수치(해수면, 기온, 예산 등)와 사건 기록입니다(HUD = 화면 위에 겹쳐 보여 주는 상태 표시).

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useT } from '../i18n'
import type { MessageKey } from '../i18n'
import { useShallow } from 'zustand/react/shallow'
import { summarize } from '../../model/world/selectors'
import { useWorldSampled } from '../../model/world/sampled'
import type { EventTone, WorldEvent } from '../../model/world/types'
import { formatSimDate } from './TimeControls'
import { formatBillions, formatNumber, formatSigned, cn } from '@/shared/lib'

/**
 * 사건 분위기 → 글머리 문구 키("안내", "성과", "주의", "위험").
 * `as const satisfies Record<…>`: 값은 정확한 키 이름으로 고정하면서, 모든 분위기가 빠짐없이 들어 있는지 검사합니다
 */
const TONE_KEY = {
  info: 'tone.info',
  good: 'tone.good',
  warn: 'tone.warn',
  danger: 'tone.danger',
} as const satisfies Record<EventTone, MessageKey>
/** 사건 분위기별 글자색. 색과 함께 글머리(글)도 보여 주므로 색을 못 봐도 구별됩니다 */
const TONE_STYLE: Record<EventTone, string> = {
  info: 'text-muted',
  good: 'text-accent',
  warn: 'text-warn',
  danger: 'text-danger',
}

/** 수치 한 칸: 이름(dt)과 값(dd), 필요하면 작은 덧붙임 글 */
function Stat({
  label,
  value,
  note,
}: {
  label: string
  value: string
  note?: string
}) {
  return (
    <div className="bg-panel-solid p-3">
      <dt className="label-caps">{label}</dt>
      <dd className="display-num text-2xl leading-tight text-ice">
        {value}
        {note ? (
          <span className="block font-sans text-xs font-normal tracking-normal text-muted">
            {note}
          </span>
        ) : null}
      </dd>
    </div>
  )
}

/** 사건 알림을 다시 읽어 주기까지의 최소 간격(ms) */
export const ANNOUNCE_MS = 3000

/** 화면 낭독기에 알릴 내용 */
interface Announcement {
  /** 지난 알림 뒤 새로 생긴 사건 수 */
  count: number
  /** 그중 가장 최근 사건 */
  event: WorldEvent
  /** 그 앞에 함께 읽을 미션 사건 안내 (오래된 순) */
  notes: WorldEvent[]
}

/**
 * 새 사건을 화면 낭독기에 알릴 내용을 정하는 훅.
 * 빠르게 재생하면 사건이 연달아 생깁니다. 생길 때마다 읽으면 낭독기가 말을 끝내지 못하므로,
 * 3초(ANNOUNCE_MS) 안에 생긴 사건은 모아 "새 사건 N건"으로 한 번만 알립니다.
 * 미션 사건의 안내(예: 재생 속도를 늦춤)는 같은 순간의 재해 기록에 가려지지 않게 함께 읽습니다
 */
function useEventAnnouncement(events: WorldEvent[]): Announcement | null {
  const [announcement, setAnnouncement] = useState<Announcement | null>(null)
  // 마지막으로 알린 사건. 처음 그릴 때 이미 있던 사건은 알리지 않으려고 처음 값을 "지금 맨 위 사건"으로 둡니다
  const announced = useRef<WorldEvent | undefined>(events.at(0))
  // 마지막으로 알린 시각과, 걸어 둔 타이머
  const lastAt = useRef(Number.NEGATIVE_INFINITY)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // 실제로 알리는 함수. 타이머가 울리는 "그 순간"의 사건 목록을 봐야 합니다(타이머를 건 뒤에 생긴 사건까지 함께 세려고).
  // useEffectEvent로 만들면 불릴 때마다 가장 최근 렌더링의 events를 읽습니다. 예전에는 ref에 최신 목록을 베껴 두었습니다
  const announce = useEffectEvent(() => {
    timer.current = undefined
    const seen = announced.current ? events.indexOf(announced.current) : -1
    const count = seen === -1 ? events.length : seen
    const event = events.at(0)
    if (!event || count === 0) return
    const notes = events
      .slice(1, count)
      .filter((e) => e.mission)
      .reverse()
    announced.current = event
    lastAt.current = performance.now()
    setAnnouncement({ count, event, notes })
  })

  // 사건 목록이 바뀔 때마다: 새 사건이 없거나 이미 타이머가 걸려 있으면 그대로 두고, 아니면 바로 알리거나(3초가 지났으면) 남은 시간만큼 타이머를 겁니다
  useEffect(() => {
    if (events.at(0) === announced.current || timer.current) return
    const wait = ANNOUNCE_MS - (performance.now() - lastAt.current)
    if (wait <= 0) announce()
    else timer.current = setTimeout(() => announce(), wait)
  }, [events])

  // 컴포넌트가 사라질 때 타이머를 지움
  useEffect(() => () => clearTimeout(timer.current), [])
  return announcement
}

/** 지구 상태 수치와 사건 기록 */
export function MissionHud() {
  const { t, pick } = useT()
  const seaLevel = useWorldSampled((s) => s.seaLevel)
  const budget = useWorldSampled((s) => s.budget)
  const storms = useWorldSampled((s) => s.storms.length)
  const fires = useWorldSampled(
    (s) => s.wildfires.filter((f) => s.year < f.year + f.durationYears).length,
  )
  const droughts = useWorldSampled(
    (s) => s.droughts.filter((d) => s.year < d.year + d.durationYears).length,
  )
  const events = useWorldSampled((s) => s.events)
  const summary = useWorldSampled(useShallow(summarize))
  const announcement = useEventAnnouncement(events)

  return (
    <div className="grid gap-4">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xs border border-line bg-line">
        <Stat
          label={t('hud.sea')}
          value={`${formatSigned(seaLevel, 2)}m`}
          note={t('hud.vs2020')}
        />
        <Stat
          label={t('hud.temp')}
          value={`${formatSigned(summary.warming, 2)}°C`}
          note={t('hud.vsPreindustrial')}
        />
        <Stat
          label={t('hud.flooded')}
          value={t('hud.count', { n: summary.floodedCities })}
          note={t('hud.floodedNote', {
            p: summary.protectedCities,
            r: summary.atRiskCities,
          })}
        />
        <Stat
          label={t('hud.displaced')}
          value={`${formatNumber(summary.displacedMillions, 1)}M`}
          note={t('hud.displacedNote')}
        />
        <Stat
          label={t('hud.storms')}
          value={t('hud.count', { n: storms })}
          note={t('hud.stormsNote')}
        />
        <Stat
          label={t('hud.fires')}
          value={t('hud.count', { n: fires })}
          note={t('hud.firesNote')}
        />
        <Stat
          label={t('hud.droughts')}
          value={t('hud.count', { n: droughts })}
          note={t('hud.droughtsNote')}
        />
        <Stat
          label={t('hud.budget')}
          value={formatBillions(budget)}
          note={t('hud.budgetNote')}
        />
      </dl>

      <section aria-labelledby="event-log-title" className="grid gap-2">
        <h3 id="event-log-title" className="label-caps">
          {t('hud.log')}
        </h3>
        {/* 새 사건을 화면 낭독기에 알림 (내용만 바뀜, 짧은 간격의 사건은 묶어서) */}
        <p role="status" className="sr-only">
          {announcement
            ? `${announcement.count > 1 ? `${t('hud.newEvents', { n: announcement.count })}. ` : ''}${[
                ...announcement.notes,
                announcement.event,
              ]
                .map((e) => `${t(TONE_KEY[e.tone])}: ${pick(e.text)}`)
                .join(' ')}`
            : ''}
        </p>
        {events.length === 0 ? (
          <p className="text-sm text-muted">{t('hud.logEmpty')}</p>
        ) : (
          <ol
            className="grid max-h-64 gap-0 overflow-y-auto pr-1"
            tabIndex={0}
            aria-labelledby="event-log-title"
          >
            {events.map((event) => (
              <li
                key={event.id}
                className="border-t border-line py-2 text-sm leading-snug"
              >
                <span
                  className={cn(
                    'mr-2 font-display text-xs font-semibold uppercase',
                    TONE_STYLE[event.tone],
                  )}
                >
                  {t(TONE_KEY[event.tone])}
                </span>
                <span className="mr-2 display-num text-xs text-muted">
                  {formatSimDate(event.year)}
                </span>
                {pick(event.text)}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
