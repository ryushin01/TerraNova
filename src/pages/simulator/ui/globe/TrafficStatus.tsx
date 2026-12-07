// 지구 아래의 운항 요약 한 줄입니다(예: "운항 여객기 33편 · 화물기 4편 · 선박 11척 · 우회 2편").

import { useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { trafficConditions } from '../../model/traffic/disruption'
import { trafficSummary } from '../../model/traffic/summary'
import { useWorldSampled } from '../../model/world/sampled'
import { useT } from '../i18n'
import { cn, useInterval } from '@/shared/lib'

/** 다시 계산하는 간격(ms). 재해의 "화면 시간 창"은 시뮬레이션이 멈춰 있어도 실제 시간으로 끝나므로, 상태가 안 바뀌어도 1초마다 다시 봐야 합니다 */
const REFRESH_MS = 1000

/** 운항 요약을 계산하는 훅 */
function useTrafficSummary() {
  // 운항에 영향을 주는 상태만 골라 구독합니다(useShallow: 안의 값이 같으면 다시 그리지 않음)
  const world = useWorldSampled(
    useShallow((s) => ({
      year: s.year,
      seaLevel: s.seaLevel,
      structures: s.structures,
      eruptions: s.eruptions,
      tsunamis: s.tsunamis,
      impacts: s.impacts,
      quakes: s.quakes,
      solarStorms: s.solarStorms,
      storms: s.storms,
    })),
  )
  // 지금 시각을 상태로 두고 1초마다 갱신합니다. 이 값이 바뀌면 아래 useMemo가 다시 계산됩니다
  const [now, setNow] = useState(() => performance.now())
  // useInterval(공용 훅): 1초마다 부르고, 컴포넌트가 사라지면 저절로 멈춤
  useInterval(() => setNow(performance.now()), REFRESH_MS)
  return useMemo(
    () => trafficSummary(trafficConditions(world, now)),
    [world, now],
  )
}

/** 운항 요약. 재해로 우회·결항·대기·발사 보류가 생기면 주황색 글로 덧붙입니다 */
export function TrafficStatus({ className }: { className?: string }) {
  const { t } = useT()
  // 0보다 큰 것만 글로(없으면 false가 되어 아래에서 걸러짐)
  const summary = useTrafficSummary()
  const extras = [
    summary.rerouted > 0 && t('traffic.rerouted', { count: summary.rerouted }),
    summary.cancelled > 0 &&
      t('traffic.cancelled', { count: summary.cancelled }),
    summary.waiting > 0 && t('traffic.waiting', { count: summary.waiting }),
    summary.launchHold && t('traffic.launchHold'),
  ].filter(Boolean)
  return (
    <p
      className={cn(
        'rounded-xs border border-line bg-panel px-3 py-1.5 text-xs text-ice',
        className,
      )}
    >
      <span className="label-caps mr-2 text-muted">{t('traffic.heading')}</span>
      <span>
        {t('traffic.summary', {
          flights: summary.flights,
          cargo: summary.cargo,
          ships: summary.ships,
        })}
      </span>
      {extras.length > 0 ? (
        <span className="text-warn"> · {extras.join(' · ')}</span>
      ) : null}
    </p>
  )
}
