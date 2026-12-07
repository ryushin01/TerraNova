// events.ts의 테스트입니다. 검사하는 주제: 운항 영향 문장.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.

import { trafficImpactText } from './events'
import type { TrafficSummary } from './summary'

const calm: TrafficSummary = {
  flights: 33,
  cargo: 4,
  rerouted: 0,
  cancelled: 0,
  ships: 11,
  waiting: 0,
  launchHold: false,
}

describe('운항 영향 문장', () => {
  it('운항이 그대로면 만들지 않는다', () => {
    expect(trafficImpactText(calm, calm)).toBeNull()
  })

  it('늘어난 우회·결항·대기와 새 발사 보류만 알린다', () => {
    const text = trafficImpactText(
      { ...calm, rerouted: 2 },
      { ...calm, rerouted: 6, cancelled: 2, waiting: 3, launchHold: true },
    )
    expect(text?.ko).toBe(
      '운항 영향: 항공기 우회 4편 · 결항 2편, 선박 대기 3척, 우주왕복선 발사 보류.',
    )
    expect(text?.en).toBe(
      'Traffic: 4 flights rerouted · 2 cancelled, 3 ships holding, shuttle launch on hold.',
    )
  })

  it('이미 미뤄진 발사는 다시 알리지 않는다', () => {
    expect(
      trafficImpactText(
        { ...calm, launchHold: true },
        { ...calm, launchHold: true },
      ),
    ).toBeNull()
  })
})
