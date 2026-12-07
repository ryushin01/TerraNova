// 미션 영역입니다: 진행 중인 미션의 목표·진행률·예정된 재해를 보여 주거나, 시작할 수 있는 미션 목록을 보여 줍니다.

import { useShallow } from 'zustand/react/shallow'
import { MISSIONS, MISSION_BY_ID } from '../../model/world/missions'
import type { Mission } from '../../model/world/missions'
import { useWorldSampled } from '../../model/world/sampled'
import { MissionResultDialog } from './MissionResultDialog'
import { formatSimDate } from './TimeControls'
import { Button } from '@/shared/ui'
import { useT } from '../i18n'
import { cn, decimalYearToDate, formatBillions } from '@/shared/lib'

/** 진행 중인(또는 끝난) 미션의 상태 카드 */
function ActiveMission({ mission }: { mission: Mission }) {
  const { t, pick, locale } = useT()
  const status = useWorldSampled((s) => s.mission?.status ?? 'active')
  // 이미 일어난 예정 재해의 id. `?? []`가 매번 새 배열을 만들 수 있어 useShallow로 감쌉니다(안 그러면 그릴 때마다 "바뀜"으로 보여 무한히 다시 그림)
  const firedIds = useWorldSampled(useShallow((s) => s.mission?.firedIds ?? []))
  const year = useWorldSampled((s) => s.year)
  // 목표 대비 지금 상태의 글. 선택자 안에서 계산해 글자(문자열)만 구독하므로, 글이 바뀔 때만 다시 그립니다
  const detail = useWorldSampled((s) => mission.evaluate(s).detail[locale])
  const quitMission = useWorldSampled((s) => s.quitMission)
  const startYear = useWorldSampled((s) => s.history[0]?.year ?? s.year)
  // 진행률(0~1): 시작한 해부터 끝나는 해까지 가운데 지금 어디인지
  const progress = Math.min(
    1,
    Math.max(0, (year - startYear) / (mission.endYear - startYear)),
  )

  return (
    <div className="grid gap-3">
      <p className="flex items-baseline justify-between gap-2">
        <strong className="font-display text-base">
          {pick(mission.title)}
        </strong>
        <span
          className={cn(
            'text-xs font-semibold',
            status === 'success'
              ? 'text-safe'
              : status === 'failed'
                ? 'text-danger'
                : 'text-accent',
          )}
        >
          {t(`mission.status.${status}`)}
        </span>
      </p>
      <p className="text-sm leading-relaxed text-muted">
        {t('mission.goal', { goal: pick(mission.goal) })}
      </p>
      <div className="grid gap-1">
        <label htmlFor="mission-progress" className="label-caps">
          {t('mission.progress', {
            now: formatSimDate(year),
            end: decimalYearToDate(mission.endYear).getUTCFullYear(),
          })}
        </label>
        <progress
          id="mission-progress"
          value={progress}
          max={1}
          className="h-2 w-full appearance-none overflow-hidden rounded-full bg-steel [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-steel [&::-webkit-progress-value]:bg-accent"
        >
          {Math.round(progress * 100)}%
        </progress>
      </div>
      <p className="rounded-xs border border-line p-2 text-sm">{detail}</p>
      {mission.schedule.length ? (
        <ul className="grid gap-1 text-sm" aria-label={t('mission.schedule')}>
          {mission.schedule.map((item) => (
            <li key={item.id} className="flex justify-between gap-2">
              <span>{pick(item.warning)}</span>
              <span
                className={
                  firedIds.includes(item.id) ? 'text-muted' : 'text-warn'
                }
              >
                {firedIds.includes(item.id)
                  ? t('mission.happened')
                  : formatSimDate(item.year)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <MissionResultDialog mission={mission} />
      <Button size="sm" onClick={quitMission}>
        {status === 'active' ? t('mission.quit') : t('mission.close')}
      </Button>
    </div>
  )
}

/** 미션 영역 */
export function MissionPanel() {
  const { t, pick } = useT()
  const missionId = useWorldSampled((s) => s.mission?.id ?? null)
  const startMission = useWorldSampled((s) => s.startMission)
  // 진행 중인 미션의 정의(없으면 undefined → 미션 목록을 보여 줌)
  const mission = missionId ? MISSION_BY_ID[missionId] : undefined

  return (
    <section
      id="mission"
      aria-labelledby="mission-title"
      className="grid scroll-mt-[calc(45svh+0.5rem)] gap-3 lg:scroll-mt-0"
    >
      <h3 id="mission-title" className="label-caps">
        {t('page.mission')}
      </h3>
      {mission ? (
        <ActiveMission mission={mission} />
      ) : (
        <>
          <p className="text-sm text-muted">{t('mission.resetWarning')}</p>
          <ul className="grid gap-2">
            {MISSIONS.map((m) => (
              <li
                key={m.id}
                className="grid gap-1.5 rounded-xs border border-line p-3"
              >
                <strong className="font-display text-sm">
                  {pick(m.title)}
                </strong>
                <span className="text-sm leading-relaxed text-muted">
                  {pick(m.brief)}
                </span>
                <span className="text-xs text-ice">
                  {t('mission.card', {
                    goal: pick(m.goal),
                    budget: formatBillions(m.budget),
                  })}
                </span>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => startMission(m.id)}
                  aria-label={t('mission.startNamed', { title: pick(m.title) })}
                >
                  {t('mission.start')}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
