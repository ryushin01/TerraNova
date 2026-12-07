// en.ts의 테스트입니다. 검사하는 주제: 지점 영어 데이터.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.

import { ALL_SITES } from './data'
import { REGION_EN, SITE_EN } from './en'

describe('지점 영어 데이터', () => {
  it('모든 지점과 지역에 영어 이름이 있다', () => {
    for (const site of ALL_SITES) {
      expect(SITE_EN[site.id]?.[0], site.id).toBeTruthy()
      if ('note' in site && site.note)
        expect(SITE_EN[site.id]?.[1], site.id).toBeTruthy()
      expect(REGION_EN[site.region], site.region).toBeTruthy()
    }
  })
})
