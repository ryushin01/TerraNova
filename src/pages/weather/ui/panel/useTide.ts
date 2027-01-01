// 그 자리의 물때를 셈할 준비: 가까운 검조소나 세계 모형의 상수를 찾아 높이 함수로 돌려줍니다.

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { LatLon } from '@/shared/lib'
import { tidesQuery } from '../../api/queries'
import { tideAt, tideSourceAt } from '../../model/tides'

export function useTide(place: LatLon, coast: boolean) {
  const { data: gauges } = useQuery({ ...tidesQuery('tides'), enabled: coast })
  const { data: model } = useQuery({
    ...tidesQuery('tides-model'),
    enabled: coast,
  })
  return useMemo(() => {
    const source = coast ? tideSourceAt(gauges, model, place) : undefined
    return (
      source && {
        ...source,
        height: (time: number) => tideAt(source.names, source.constants, time),
      }
    )
  }, [gauges, model, place, coast])
}
export type Tide = NonNullable<ReturnType<typeof useTide>>
