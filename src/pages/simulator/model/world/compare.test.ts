// 시나리오 비교(compareScenarios)를 검사합니다: 시나리오 표의 2100년 값과 맞는지, 시나리오 순서대로 나빠지는지,
// 지은 구조물이 결과에 들어가는지, 2100년이 지나면 비교하지 않는지. 순수 함수라 상태 객체만 넘겨 결과를 비교합니다.
import { COMPARE_YEAR, compareScenarios } from './compare'
import { SCENARIOS } from './scenario'

const start = {
  year: 2020,
  seaLevel: 0,
  structures: [],
  eruptions: [],
  impacts: [],
}

describe('시나리오 비교', () => {
  it('2020년에서 시작하면 2100년 해수면·기온이 시나리오 표의 값과 같다', () => {
    const outcomes = compareScenarios(start)
    expect(outcomes).toHaveLength(4)
    for (const o of outcomes ?? []) {
      expect(o.seaLevel).toBeCloseTo(SCENARIOS[o.scenario].rise2100, 2)
      expect(o.warming).toBeCloseTo(SCENARIOS[o.scenario].temp2100, 1)
    }
  })

  it('배출이 많은 시나리오일수록 해수면과 잠기는 도시가 줄지 않는다', () => {
    const outcomes = compareScenarios({ ...start, year: 2040, seaLevel: 0.1 })
    const sea = (outcomes ?? []).map((o) => o.seaLevel)
    const flooded = (outcomes ?? []).map((o) => o.floodedCities)
    expect(sea).toEqual([...sea].sort((a, b) => a - b))
    expect(flooded).toEqual([...flooded].sort((a, b) => a - b))
    // 빙상 붕괴(1.6m)에서는 낮은 해안 도시가 잠기고 옮겨 갈 사람이 생김
    const extreme = outcomes?.at(-1)
    expect(extreme?.floodedCities).toBeGreaterThan(0)
    expect(extreme?.displacedMillions).toBeGreaterThan(0)
  })

  it('지금 해수면에서 이어 가므로, 이미 오른 만큼 2100년 값도 높다', () => {
    const base = compareScenarios(start)?.[0].seaLevel ?? 0
    const raised = compareScenarios({ ...start, seaLevel: 2 })?.[0].seaLevel
    expect(raised).toBeCloseTo(base + 2, 5)
  })

  it('해수면 상승을 늦추는 구조물을 지었으면 그만큼 낮게 나온다', () => {
    const curtain = {
      ...start,
      structures: [
        {
          id: 'a',
          kind: 'glacier-curtain' as const,
          siteId: 'thwaites',
          startYear: 2020,
          completeYear: 2023,
        },
      ],
    }
    const without = compareScenarios(start)?.[2].seaLevel ?? 0
    const withCurtain = compareScenarios(curtain)?.[2].seaLevel ?? 0
    expect(withCurtain).toBeLessThan(without)
  })

  it('2100년이 지났으면 비교하지 않는다(null)', () => {
    expect(compareScenarios({ ...start, year: COMPARE_YEAR })).toBeNull()
  })
})
