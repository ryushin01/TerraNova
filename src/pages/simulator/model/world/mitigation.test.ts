// 테스트 파일입니다. 검사하는 주제: 온실가스 감축.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.
// toBeCloseTo: 소수 계산은 오차가 있어(0.1 + 0.2 ≠ 0.3) 정확히 같은지가 아니라 "충분히 가까운지"를 봅니다.

import { riseReduction, warming } from './engine'
import { useWorld } from './store'

const renewables = [
  {
    id: 'r',
    kind: 'renewable-transition' as const,
    siteId: 'global',
    startYear: 2026,
    completeYear: 2036,
  },
]

describe('온실가스 감축', () => {
  beforeEach(() => useWorld.getState().reset())

  it('완공 뒤 효과가 25년에 걸쳐 커진다', () => {
    const base = (year: number) =>
      warming({ year, scenario: 'mid', structures: [], eruptions: [] })
    const withPolicy = (year: number) =>
      warming({ year, scenario: 'mid', structures: renewables, eruptions: [] })
    expect(withPolicy(2035)).toBeCloseTo(base(2035))
    expect(base(2048.5) - withPolicy(2048.5)).toBeCloseTo(0.3)
    expect(base(2070) - withPolicy(2070)).toBeCloseTo(0.6)
    expect(riseReduction(renewables, 2061)).toBeCloseTo(0.1)
  })

  it('전 지구 정책은 위치 없이 한 번만 지을 수 있다', () => {
    useWorld.setState({ budget: 5000 })
    expect(useWorld.getState().build('carbon-capture', 'global').ok).toBe(true)
    expect(useWorld.getState().build('carbon-capture', 'global').ok).toBe(false)
    expect(useWorld.getState().build('renewable-transition', 'tokyo').ok).toBe(
      false,
    )
  })
})
