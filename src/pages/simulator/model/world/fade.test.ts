// fade.ts의 테스트입니다. 검사하는 주제: 화산재 구름 / 태양 폭풍 세기.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.
// toBeCloseTo: 소수 계산은 오차가 있어(0.1 + 0.2 ≠ 0.3) 정확히 같은지가 아니라 "충분히 가까운지"를 봅니다.

import { ashCloud, solarFade } from './fade'
import { ashRadiusKm } from './engine'
import type { Eruption, SolarStorm } from './types'

const NOW = 100_000

function eruption(startedAt: number, year = 2030): Eruption {
  return {
    id: 'e1',
    volcanoId: 'eyjafjallajokull',
    requestedVei: 5,
    vei: 5,
    year,
    startedAt,
    ashRadiusKm: ashRadiusKm(5),
    affectedCityIds: [],
  }
}

function storm(startedAt: number, year = 2030): SolarStorm {
  return {
    id: 's1',
    level: 'g4',
    year,
    startedAt,
    auroraLat: 45,
    satellitesLost: 5,
    impacts: [],
  }
}

describe('화산재 구름', () => {
  it('처음엔 반지름의 20%에서 시작해 4.8초 뒤 다 퍼진다', () => {
    expect(ashCloud(eruption(NOW), 2030, NOW)?.radiusKm).toBeCloseTo(
      ashRadiusKm(5) * 0.2,
    )
    expect(ashCloud(eruption(NOW - 5_000), 2030, NOW)?.radiusKm).toBe(
      ashRadiusKm(5),
    )
  })

  it('화면 40초까지 짙고, 60초가 지나면 사라진다', () => {
    expect(ashCloud(eruption(NOW - 30_000), 2030, NOW)?.amount).toBeCloseTo(
      0.85,
    )
    expect(ashCloud(eruption(NOW - 61_000), 2030, NOW)).toBeNull()
  })

  it('시뮬레이션으로 3년이 지나면 사라진다', () => {
    expect(ashCloud(eruption(NOW - 1_000, 2030), 2033, NOW)).toBeNull()
  })
})

describe('태양 폭풍 세기', () => {
  it('2초에 걸쳐 밝아지고 30초 동안 유지된다', () => {
    expect(solarFade(storm(NOW - 1_000), 2030, NOW)).toBeCloseTo(0.5)
    expect(solarFade(storm(NOW - 20_000), 2030, NOW)).toBe(1)
  })

  it('화면 50초나 시뮬레이션 약 11일이 지나면 0', () => {
    expect(solarFade(storm(NOW - 51_000), 2030, NOW)).toBe(0)
    expect(solarFade(storm(NOW - 10_000, 2030), 2030.04, NOW)).toBe(0)
  })
})
