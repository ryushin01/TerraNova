// format.ts의 테스트입니다. 검사하는 주제: format.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// 이 파일은 describe·it·expect를 vitest에서 직접 가져옵니다(설정상 가져오지 않아도 되지만, 어디서 온 이름인지 드러납니다).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.

import { describe, expect, it } from 'vitest'
import { formatBillions, formatPopulation, formatSigned } from './format'

describe('format', () => {
  it('부호를 붙인다', () => {
    expect(formatSigned(1.234)).toBe('+1.2')
    expect(formatSigned(-0.5)).toBe('−0.5')
    expect(formatSigned(0)).toBe('0.0')
  })

  it('금액을 B·T 단위로 줄인다', () => {
    expect(formatBillions(450)).toBe('$450B')
    expect(formatBillions(5200)).toBe('$5.20T')
  })

  it('인구를 백만·천 명 단위로 쓴다', () => {
    expect(formatPopulation(12.34)).toBe('12.3백만 명')
    expect(formatPopulation(0.25)).toBe('250천 명')
  })
})
