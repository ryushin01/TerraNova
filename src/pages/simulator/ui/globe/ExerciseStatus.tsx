import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { cn } from '@/shared/lib'
import {
  EXERCISE_COMPACT_WIDTH,
  exerciseConditions,
  exerciseLive,
  exerciseReports,
  exerciseRoster,
  sunDirection,
} from '../../model/military/exercise'
import type { ExerciseReport } from '../../model/military/exercise'
import { militaryClock, useMilitary } from '../../model/military/store'
import { trafficConditions } from '../../model/traffic/disruption'
import { useWorld } from '../../model/world/store'
import { useT } from '../i18n'
import type { MessageKey } from '../i18n'

/** 대형 이름 → 문구 키 (상시 편대·함대·훈련 장면 대형 모두) */
const FORMATION_KEYS = new Map<string, MessageKey>([
  ['finger-four', 'mil.formation.finger-four'],
  ['echelon-right', 'mil.formation.echelon-right'],
  ['line-abreast', 'mil.formation.line-abreast'],
  ['trail', 'mil.formation.trail'],
  ['diamond', 'mil.formation.diamond'],
  ['circular', 'mil.formation.circular'],
  ['column', 'mil.formation.column'],
  ['wedge', 'mil.formation.wedge'],
  ['echelon', 'mil.formation.echelon'],
  ['arrow', 'mil.formation.arrow'],
  ['break', 'mil.formation.break'],
  ['wall', 'mil.formation.wall'],
  ['refuel-wait', 'mil.formation.refuel-wait'],
  ['refuel-contact', 'mil.formation.refuel-contact'],
])

export const formationKey = (name: string): MessageKey =>
  FORMATION_KEYS.get(name) ?? 'mil.formation.wedge'

/** 재해·낮밤·헬기 단계가 시뮬레이션이 멈춰 있어도 바뀌므로 1초마다 다시 봄 */
const REFRESH_MS = 1000

const COMPACT_QUERY = `(max-width: ${EXERCISE_COMPACT_WIDTH - 1}px)`

function subscribeCompact(onChange: () => void) {
  const query = window.matchMedia(COMPACT_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** 작은 화면(기체 수를 줄여 그리는 화면)인지. 사전 렌더링과 처음 그릴 때는 넓은 화면으로 봄 */
function useCompactScreen(): boolean {
  return useSyncExternalStore(
    subscribeCompact,
    () => window.matchMedia(COMPACT_QUERY).matches,
    () => false,
  )
}

function readReports(
  korea: boolean,
  pacific: boolean,
  compact: boolean,
  _tick: number,
): ExerciseReport[] {
  const world = useWorld.getState()
  const now = performance.now()
  const conditions = exerciseConditions(
    trafficConditions(world, now),
    sunDirection(world),
  )
  return exerciseReports(
    { korea, pacific },
    exerciseRoster(compact),
    conditions,
    militaryClock.t,
    exerciseLive.helos,
  )
}

/** 훈련 장면 요약 (1초마다) */
export function useExerciseReports(): ExerciseReport[] {
  const korea = useMilitary((s) => s.enabled && s.exercises.korea)
  const pacific = useMilitary((s) => s.enabled && s.exercises.pacific)
  const compact = useCompactScreen()
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), REFRESH_MS)
    return () => window.clearInterval(id)
  }, [])
  // tick: 1초마다 다시 읽음 (재해 시간 창·헬기 단계·대형은 상태 저장소 밖에서 바뀜)
  return useMemo(
    () => readReports(korea, pacific, compact, tick),
    [korea, pacific, compact, tick],
  )
}

/** 장면마다 멈춤·옮김 까닭 (없으면 빈 목록) */
export function useHoldText() {
  const { t } = useT()
  return (r: ExerciseReport): string[] =>
    [
      r.air && t(`ex.hold.${r.air}`),
      !r.air && r.display && r.display !== 'ash' && r.display !== 'solar'
        ? t(`ex.display.${r.display}`)
        : '',
      !r.air && r.helo === 'storm' ? t('ex.heloHold.storm') : '',
      r.shifted ? t('ex.shifted') : '',
    ].filter((s): s is string => Boolean(s))
}

/** 화면 읽기용 장면 설명: 수, 편대마다 지금 대형, 헬기 단계, 멈춤·옮김 */
export function useSceneText() {
  const { t, pick } = useT()
  const holds = useHoldText()
  const formation = (name: string) => t(formationKey(name))
  return (r: ExerciseReport): string => {
    const details = [
      t('ex.planes', { n: r.aircraft }),
      r.ships > 0 ? t('ex.ships', { n: r.ships }) : '',
      ...r.formations.map((f) =>
        t('ex.formationOf', {
          name: pick(f.name),
          formation:
            f.from === f.to
              ? formation(f.from)
              : t('ex.changing', {
                  from: formation(f.from),
                  to: formation(f.to),
                }),
        }),
      ),
      ...r.helos.map((phase) => t(`ex.helo.${phase}`)),
      ...holds(r),
    ].filter(Boolean)
    return t('ex.scene', { name: pick(r.name), details: details.join(' · ') })
  }
}

/**
 * 지구 아래 훈련 요약. 보이는 글은 짧게, 화면 읽기 프로그램에는 장면마다 대형·헬기·멈춤까지 읽어 줌
 */
export function ExerciseStatus({ className }: { className?: string }) {
  const { t } = useT()
  const reports = useExerciseReports()
  const sceneText = useSceneText()
  const holds = useHoldText()
  const on = reports.filter((r) => r.on)
  const warnings = on.flatMap(holds)
  return (
    <p
      className={cn(
        'rounded-xs border border-line bg-panel px-3 py-1.5 text-xs text-ice',
        className,
      )}
    >
      <span className="label-caps mr-2 text-muted">
        {t('ex.statusHeading')}
      </span>
      {on.length === 0 ? (
        t('ex.none')
      ) : (
        <>
          <span aria-hidden="true">
            {t('ex.short', {
              scenes: on.length,
              planes: on.reduce((n, r) => n + r.aircraft, 0),
              ships: on.reduce((n, r) => n + r.ships, 0),
              helos: on.reduce((n, r) => n + r.helos.length, 0),
            })}
            {warnings.length > 0 ? (
              <span className="text-warn"> · {warnings.join(' · ')}</span>
            ) : null}
          </span>
          <span className="sr-only">{on.map(sceneText).join(' ')}</span>
        </>
      )}
    </p>
  )
}
