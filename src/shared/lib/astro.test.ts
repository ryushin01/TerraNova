// astro.ts의 테스트입니다. 검사하는 주제: astro.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// 이 파일은 describe·it·expect를 vitest에서 직접 가져옵니다(설정상 가져오지 않아도 되지만, 어디서 온 이름인지 드러납니다).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.
// toBeCloseTo: 소수 계산은 오차가 있어(0.1 + 0.2 ≠ 0.3) 정확히 같은지가 아니라 "충분히 가까운지"를 봅니다.

import { describe, expect, it } from 'vitest'
import {
  dateToDecimalYear,
  decimalYearToDate,
  northernSeason,
  seasonKey,
  subsolarPoint,
} from './astro'

describe('astro', () => {
  it('소수 연도와 날짜를 서로 바꾼다', () => {
    const date = new Date(Date.UTC(2026, 10, 12, 3, 0))
    const year = dateToDecimalYear(date)
    expect(decimalYearToDate(year).getTime()).toBeCloseTo(date.getTime(), -3)
  })

  it('하지에는 태양 직하점이 북회귀선 근처다', () => {
    const p = subsolarPoint(
      dateToDecimalYear(new Date(Date.UTC(2026, 5, 21, 12))),
    )
    expect(p.lat).toBeGreaterThan(23)
    expect(Math.abs(p.lon)).toBeLessThan(1)
  })

  it('동지에는 남회귀선, UTC 3시에는 동경 135도 근처다', () => {
    const p = subsolarPoint(
      dateToDecimalYear(new Date(Date.UTC(2026, 11, 21, 3))),
    )
    expect(p.lat).toBeLessThan(-23)
    expect(p.lon).toBeCloseTo(135, 0)
  })

  it('계절 값과 이름', () => {
    const july = dateToDecimalYear(new Date(Date.UTC(2026, 6, 1)))
    const jan = dateToDecimalYear(new Date(Date.UTC(2026, 0, 15)))
    expect(northernSeason(july)).toBeGreaterThan(0.8)
    expect(northernSeason(jan)).toBeLessThan(-0.8)
    expect(seasonKey(july)).toBe('summer')
    expect(seasonKey(jan)).toBe('winter')
  })
})
