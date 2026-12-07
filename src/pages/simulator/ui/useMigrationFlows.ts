// 인구 이동 흐름을 계산해 주는 훅입니다(지구 위의 선과, 지구 아래 요약 글이 함께 씀).

import { useEffect, useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { migrationFlows } from '../model/migration/flows'
import { transientUntil } from '../model/render'
import { useWorldSampled } from '../model/world/sampled'

/**
 * 인구 이동 흐름.
 * 재해 피난 흐름은 재해 효과가 끝나면(60초 뒤) 사라져야 합니다. 그렇다고 1초마다 다시 계산하면 멈춰 있을 때도 화면이 계속 다시 그려집니다.
 * 그래서 "효과가 끝나는 바로 그 시각"에 타이머를 한 번만 걸어 다시 계산합니다
 */
export function useMigrationFlows() {
  // 계산에 필요한 값만 골라 구독. useShallow는 고른 객체의 "안쪽 값"이 같으면 같은 것으로 봐서, 매번 새 객체가 만들어져도 다시 그리지 않게 합니다
  const world = useWorldSampled(
    useShallow((s) => ({
      seaLevel: s.seaLevel,
      structures: s.structures,
      year: s.year,
      tsunamis: s.tsunamis,
      quakes: s.quakes,
      impacts: s.impacts,
      eruptions: s.eruptions,
      wildfires: s.wildfires,
      solarStorms: s.solarStorms,
    })),
  )
  // now를 상태로 두고, 아래 타이머가 바꿔 주면 다시 계산됩니다. useState에 함수를 넘기면 처음 한 번만 실행됩니다
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    // 재해 효과가 끝날 때까지 남은 시간. 끝났거나 재해가 없으면(음수·−Infinity) 타이머를 걸지 않습니다.
    // `!(wait > 0)`으로 쓴 까닭: wait가 NaN이어도 걸러집니다
    const wait = transientUntil(world) - performance.now()
    if (!(wait > 0)) return
    const id = window.setTimeout(() => setNow(performance.now()), wait + 50)
    return () => window.clearTimeout(id)
  }, [world])
  // useMemo: world나 now가 바뀔 때만 다시 계산. 새 재해가 생긴 직후에는 now가 재해 시작보다 이르지만, 계산에서는 "최근"으로 들어가므로 괜찮습니다
  return useMemo(() => migrationFlows(world, now), [world, now])
}
