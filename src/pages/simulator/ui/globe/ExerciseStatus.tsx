// 지구 아래의 훈련 장면 요약과, 그 요약을 만드는 훅들입니다(위성·군사 패널도 같은 훅을 씀).

import { useMemo, useState } from 'react'
import { cn, useInterval, useMediaQuery } from '@/shared/lib'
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

/**
 * 대형 이름 → 문구 키(상시 편대·함대와 훈련 장면의 대형을 모두 담음).
 * Map을 쓴 까닭: 이름이 문자열 변수로 들어오므로, 객체에서 꺼내는 것보다 "없을 수도 있음"이 타입에 드러나는 get이 안전합니다
 */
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

/** 대형 이름의 문구 키. 모르는 이름이면 쐐기(V자)로 */
export const formationKey = (name: string): MessageKey =>
  FORMATION_KEYS.get(name) ?? 'mil.formation.wedge'

/** 다시 읽는 간격(ms). 재해·낮밤·헬기 단계는 시뮬레이션이 멈춰 있어도 바뀌므로 1초마다 다시 봅니다 */
const REFRESH_MS = 1000

/** 작은 화면인지 묻는 미디어 쿼리(3D 층이 기체 수를 줄이는 기준과 같은 폭) */
const COMPACT_QUERY = `(max-width: ${EXERCISE_COMPACT_WIDTH - 1}px)`

/** 지금 순간의 훈련 요약을 계산합니다. 마지막 인자 _tick은 계산에 쓰지 않습니다: 1초마다 바뀌는 값을 넘겨 useMemo가 다시 계산하게 만드는 용도입니다(이름 앞의 _는 "안 쓰는 인자"라는 표시) */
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

/** 훈련 장면 요약을 1초마다 새로 구하는 훅 */
export function useExerciseReports(): ExerciseReport[] {
  const korea = useMilitary((s) => s.enabled && s.exercises.korea)
  const pacific = useMilitary((s) => s.enabled && s.exercises.pacific)
  // 작은 화면(기체 수를 줄여 그리는 화면)인지. 사전 렌더링과 하이드레이션 때는 넓은 화면으로 봅니다(서버 HTML과 어긋나지 않게)
  const compact = useMediaQuery(COMPACT_QUERY)
  const [tick, setTick] = useState(0)
  useInterval(() => setTick((n) => n + 1), REFRESH_MS)
  // tick이 1초마다 바뀌어 다시 읽습니다(재해의 시간 창, 헬기 단계, 대형은 상태 저장소 밖에서 바뀌므로 구독으로는 알 수 없음)
  return useMemo(
    () => readReports(korea, pacific, compact, tick),
    [korea, pacific, compact, tick],
  )
}

/**
 * 장면마다 "멈추거나 옮긴 까닭"을 글 목록으로 만드는 함수를 돌려주는 훅(없으면 빈 목록).
 * 훅이 함수를 돌려주는 까닭: 안에서 번역 훅(useT)을 써야 하는데, 훅은 반복문·콜백 안에서 부를 수 없기 때문입니다
 */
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
      // `(s): s is string => Boolean(s)`: 빈 값(false, '')을 걸러 내면서 결과 타입을 string[]으로 좁히는 타입 가드
    ].filter((s): s is string => Boolean(s))
}

/** 화면 낭독기용 장면 설명을 만드는 함수를 돌려주는 훅: 기체·함정 수, 편대마다 지금 대형, 헬기 단계, 멈춤·옮김 */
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
 * 지구 아래의 훈련 요약.
 * 보이는 글은 짧게 하고(aria-hidden), 화면 낭독기에는 장면마다 대형·헬기·멈춤까지 자세히 읽어 줍니다(sr-only).
 * 같은 정보를 "눈으로 볼 때"와 "귀로 들을 때"에 맞게 따로 준비한 것입니다
 */
export function ExerciseStatus({ className }: { className?: string }) {
  const { t } = useT()
  const reports = useExerciseReports()
  const sceneText = useSceneText()
  // 켜진 장면만 추리고, 그 장면들의 멈춤 까닭을 한 배열로 폅니다(flatMap)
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
