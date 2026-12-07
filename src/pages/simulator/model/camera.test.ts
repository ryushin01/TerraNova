// camera.ts의 테스트입니다. 검사하는 주제: orbitPosition.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.
// toBeCloseTo: 소수 계산은 오차가 있어(0.1 + 0.2 ≠ 0.3) 정확히 같은지가 아니라 "충분히 가까운지"를 봅니다.

import { MAX_DISTANCE, MIN_DISTANCE, orbitPosition } from './camera'

describe('orbitPosition', () => {
  it('거리를 유지한 채 돌린다', () => {
    const next = orbitPosition([0, 0, 3], Math.PI / 2, 0)
    expect(Math.hypot(...next)).toBeCloseTo(3)
    expect(next[0]).toBeCloseTo(3)
  })

  it('극을 넘어가지 않고 확대 범위를 지킨다', () => {
    const top = orbitPosition([0, 0, 3], 0, -10)
    expect(top[1]).toBeLessThan(3)
    expect(Math.hypot(...orbitPosition([0, 0, 3], 0, 0, 0.01))).toBeCloseTo(
      MIN_DISTANCE,
    )
    expect(Math.hypot(...orbitPosition([0, 0, 3], 0, 0, 100))).toBeCloseTo(
      MAX_DISTANCE,
    )
  })
})
