// data.ts의 테스트입니다. 검사하는 주제: site data.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.

import { ALL_SITES, CITIES, STRAITS, getSite } from './data'

describe('site data', () => {
  it('id가 겹치지 않는다', () => {
    const ids = ALL_SITES.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('좌표가 범위 안에 있다', () => {
    for (const s of ALL_SITES) {
      expect(Math.abs(s.lat)).toBeLessThanOrEqual(90)
      expect(Math.abs(s.lon)).toBeLessThanOrEqual(180)
    }
  })

  it('해협 댐이 보호하는 도시는 모두 존재한다', () => {
    for (const strait of STRAITS) {
      for (const id of strait.protects) expect(getSite(id)?.kind).toBe('city')
    }
    expect(CITIES.length).toBeGreaterThan(30)
  })
})
