// astro.ts의 테스트입니다. 검사하는 주제: astro.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// 이 파일은 describe·it·expect를 vitest에서 직접 가져옵니다(설정상 가져오지 않아도 되지만, 어디서 온 이름인지 드러납니다).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.
// toBeCloseTo: 소수 계산은 오차가 있어(0.1 + 0.2 ≠ 0.3) 정확히 같은지가 아니라 "충분히 가까운지"를 봅니다.

import { describe, expect, it } from 'vitest'
import {
  dateToDecimalYear,
  decimalYearToDate,
  equatorialToLatLon,
  moonEquatorial,
  northernSeason,
  seasonKey,
  siderealAngle,
  subsolarPoint,
} from './astro'
import { latLonToVector3 } from './geo'
import type { LatLon } from './geo'

/** 두 방향 사이의 각(도) */
function separation(a: LatLon, b: LatLon) {
  const [ax, ay, az] = latLonToVector3(a)
  const [bx, by, bz] = latLonToVector3(b)
  return (Math.acos(Math.min(1, ax * bx + ay * by + az * bz)) * 180) / Math.PI
}

/** 그 시각 달이 지구 고정 좌표에서 있는 방향과 태양 직하점 */
function moonAndSun(date: Date) {
  const year = dateToDecimalYear(date)
  const { ra, dec } = moonEquatorial(year)
  return {
    moon: equatorialToLatLon(ra, dec, siderealAngle(year)),
    sun: subsolarPoint(year),
  }
}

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

  it('하늘 회전각은 J2000의 그리니치 항성시(280.46도)와 몇 도 안으로 맞는다', () => {
    const angle = siderealAngle(
      dateToDecimalYear(new Date(Date.UTC(2000, 0, 1, 12))),
    )
    expect(Math.abs(((angle - 280.46 + 540) % 360) - 180)).toBeLessThan(3)
  })

  it('적경이 하늘 회전각과 같은 천체는 경도 0도 위에 있다', () => {
    expect(equatorialToLatLon(100, 20, 100)).toEqual({ lat: 20, lon: 0 })
    expect(equatorialToLatLon(10, -5, 100).lon).toBeCloseTo(-90)
  })

  it('달은 개기일식 때 태양과 겹치고 보름달 때 반대편에 있다', () => {
    // 2024-04-08 18:18 UTC 북미 개기일식, 2024-04-23 23:49 UTC 보름
    const eclipse = moonAndSun(new Date(Date.UTC(2024, 3, 8, 18, 18)))
    expect(separation(eclipse.moon, eclipse.sun)).toBeLessThan(3)
    const full = moonAndSun(new Date(Date.UTC(2024, 3, 23, 23, 49)))
    expect(separation(full.moon, full.sun)).toBeGreaterThan(174)
  })
})
