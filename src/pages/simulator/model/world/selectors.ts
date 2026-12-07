// 세계 상태에서 화면에 보여 줄 값을 "계산해 꺼내는" 함수(선택자) 모음입니다.
// 상태에는 원본 값(해수면, 구조물)만 두고, 거기서 나오는 값(잠긴 도시 수 등)은 필요할 때 계산합니다.
// 같은 정보를 두 곳에 저장하지 않으면 둘이 어긋날 일이 없습니다.

import { CITIES } from '../site/data'
import { cityState, floodedArea, riseRate, warming } from './engine'
import type { CityState, WorldState } from './types'
import { displacedFromFlooding } from '../migration/flows'

/**
 * 도시마다 침수 상태를 구해 { 도시 id: 상태 } 객체로 돌려줍니다.
 * Pick<WorldState, …>은 "WorldState에서 이 세 필드만 있으면 된다"는 뜻으로, 꼭 필요한 것만 요구해 테스트하기 쉽게 합니다
 */
export function cityStates(
  state: Pick<WorldState, 'seaLevel' | 'structures' | 'year'>,
): Record<string, CityState> {
  return Object.fromEntries(
    CITIES.map((city) => [city.id, cityState(city, state)]),
  )
}

/** 화면 오른쪽 상태판에 보이는 요약 수치 */
export interface WorldSummary {
  warming: number
  riseRateMmPerYear: number
  floodedAreaKm2: number | null
  floodedCities: number
  protectedCities: number
  atRiskCities: number
  displacedMillions: number
}

/** 세계 상태를 요약 수치로 바꿉니다 */
export function summarize(state: WorldState): WorldSummary {
  const states = cityStates(state)
  let floodedCities = 0
  let protectedCities = 0
  let atRiskCities = 0
  let displacedMillions = 0
  // 도시를 한 바퀴 돌며 상태별로 셈
  for (const city of CITIES) {
    const s = states[city.id]
    if (s === 'flooded') {
      floodedCities++
      // 잠긴 도시는 저지대 인구의 일부가 떠난다고 봅니다(지구 위 인구 이동 흐름과 같은 식을 써서 숫자가 서로 맞음)
      displacedMillions += displacedFromFlooding(city, state.seaLevel)
    } else if (s === 'protected') protectedCities++
    else if (s === 'at-risk') atRiskCities++
  }
  return {
    warming: warming(state),
    // 해수면 상승 속도는 m/년 → mm/년으로
    riseRateMmPerYear: riseRate(state) * 1000,
    // 침수 면적은 고도 자료(floodCurve)를 받은 뒤에만 계산할 수 있어, 아직이면 null
    floodedAreaKm2: state.floodCurve
      ? floodedArea(state.floodCurve, state.seaLevel)
      : null,
    floodedCities,
    protectedCities,
    atRiskCities,
    displacedMillions,
  }
}
