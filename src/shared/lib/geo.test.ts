// geo.ts의 테스트입니다. 검사하는 주제: geo.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// 이 파일은 describe·it·expect를 vitest에서 직접 가져옵니다(설정상 가져오지 않아도 되지만, 어디서 온 이름인지 드러납니다).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.
// toBeCloseTo: 소수 계산은 오차가 있어(0.1 + 0.2 ≠ 0.3) 정확히 같은지가 아니라 "충분히 가까운지"를 봅니다.

import { describe, expect, it } from 'vitest'
import { distanceKm, latLonToVector3, vector3ToLatLon } from './geo'

describe('geo', () => {
  it('북극은 +Y 방향이다', () => {
    const [x, y, z] = latLonToVector3({ lat: 90, lon: 0 })
    expect(y).toBeCloseTo(1)
    expect(Math.abs(x) + Math.abs(z)).toBeCloseTo(0)
  })

  it('위경도 ↔ 벡터 변환이 서로 되돌려진다', () => {
    for (const p of [
      { lat: 37.5, lon: 127 },
      { lat: -33.9, lon: 151.2 },
      { lat: 40.7, lon: -74 },
      { lat: 0, lon: 179.5 },
    ]) {
      const back = vector3ToLatLon(latLonToVector3(p, 2))
      expect(back.lat).toBeCloseTo(p.lat, 6)
      expect(back.lon).toBeCloseTo(p.lon, 6)
    }
  })

  it('서울–도쿄 거리가 약 1,150km다', () => {
    const d = distanceKm(
      { lat: 37.57, lon: 126.98 },
      { lat: 35.68, lon: 139.69 },
    )
    expect(d).toBeGreaterThan(1100)
    expect(d).toBeLessThan(1200)
  })
})
