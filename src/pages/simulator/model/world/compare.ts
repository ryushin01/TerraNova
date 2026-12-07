// 시나리오 나란히 비교: "지금 상태(해수면·지은 구조물·지난 분화와 충돌)에서 시나리오만 바꿔 2100년까지 가면 어떻게 되는가"를 계산합니다.
// 시간 진행(engine.step)과 같은 식(riseRate·warming·cityState)을 그대로 쓰므로, 고른 시나리오의 줄은 "이대로 두면"의 결과와 같습니다.
// 폭풍·쓰나미·산불처럼 난수로 생기는 재해는 넣지 않습니다(비교할 때마다 값이 달라지면 시나리오 차이를 읽을 수 없어서).

import { CITIES } from '../site/data'
import { displacedFromFlooding } from '../migration/flows'
import { cityState, riseRate, warming } from './engine'
import { SCENARIOS } from './scenario'
import type { ScenarioId } from './scenario'
import type { WorldState } from './types'

/** 비교의 끝 연도. 시나리오 표(IPCC)가 2100년 값을 기준으로 하므로 같은 해에 맞춥니다 */
export const COMPARE_YEAR = 2100

/** 적분 한 걸음(년). 0.25년이면 2020→2100이 320걸음으로, 시간 진행의 결과와 0.01m 안쪽으로 같습니다 */
const STEP_YEARS = 0.25

/** 시나리오 하나의 2100년 결과 */
export interface ScenarioOutcome {
  scenario: ScenarioId
  /** 해수면 상승(m) */
  seaLevel: number
  /** 산업화 이전 대비 기온 상승(°C) */
  warming: number
  /** 잠긴 도시 수 */
  floodedCities: number
  /** 잠긴 도시에서 옮겨 가야 하는 사람(백만 명) */
  displacedMillions: number
}

/** 비교에 필요한 세계 상태의 필드만 고른 타입(테스트에서 전체 상태를 만들지 않아도 되게) */
export type CompareWorld = Pick<
  WorldState,
  'year' | 'seaLevel' | 'structures' | 'eruptions' | 'impacts'
>

/**
 * 네 시나리오 각각을 지금부터 2100년까지 진행한 결과를 시나리오 표 순서대로 돌려줍니다.
 * 이미 2100년이 지났으면 앞으로 갈 날이 없으므로 null(화면은 안내 글을 보여 줌)
 */
export function compareScenarios(
  world: CompareWorld,
): ScenarioOutcome[] | null {
  if (world.year >= COMPARE_YEAR) return null
  return Object.values(SCENARIOS).map((s) => {
    // 해수면은 상승 속도를 조금씩 더해 갑니다(engine.step과 같은 방식). 마지막 걸음은 2100년에 딱 맞게 짧게 자름
    let seaLevel = world.seaLevel
    for (let year = world.year; year < COMPARE_YEAR; year += STEP_YEARS) {
      const dt = Math.min(STEP_YEARS, COMPARE_YEAR - year)
      seaLevel +=
        riseRate({ year, scenario: s.id, structures: world.structures }) * dt
    }
    const end = { ...world, year: COMPARE_YEAR, seaLevel, scenario: s.id }
    let floodedCities = 0
    let displacedMillions = 0
    for (const city of CITIES) {
      if (cityState(city, end) !== 'flooded') continue
      floodedCities++
      displacedMillions += displacedFromFlooding(city, seaLevel)
    }
    return {
      scenario: s.id,
      seaLevel,
      warming: warming(end),
      floodedCities,
      displacedMillions,
    }
  })
}
