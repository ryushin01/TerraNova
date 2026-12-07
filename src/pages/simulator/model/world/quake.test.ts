// 테스트 파일입니다. 검사하는 주제: 지진.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.
// toBeCloseTo: 소수 계산은 오차가 있어(0.1 + 0.2 ≠ 0.3) 정확히 같은지가 아니라 "충분히 가까운지"를 봅니다.

import { FAULTS } from '../site/data'
import {
  quakeImpacts,
  quakeSevereRadiusKm,
  quakeStrongRadiusKm,
} from './hazards'
import { useWorld } from './store'

const anatolian = FAULTS.find((f) => f.id === 'north-anatolian')!

describe('지진', () => {
  beforeEach(() => useWorld.getState().reset())

  it('규모가 1 오르면 피해 반경이 약 3.2배가 된다', () => {
    expect(quakeSevereRadiusKm(7)).toBeCloseTo(31.6, 0)
    expect(quakeSevereRadiusKm(8) / quakeSevereRadiusKm(7)).toBeCloseTo(3.16, 1)
    expect(quakeStrongRadiusKm(7)).toBeCloseTo(quakeSevereRadiusKm(7) * 2.5)
  })

  it('북아나톨리아 규모 7.6은 이스탄불에 큰 피해를 주고, 내진 보강은 한 단계 낮춘다', () => {
    const raw = quakeImpacts(anatolian, 7.6, [], 2030)
    expect(raw.find((i) => i.cityId === 'istanbul')?.outcome).toBe('severe')
    const retrofit = [
      {
        id: 'r',
        kind: 'seismic-retrofit' as const,
        siteId: 'istanbul',
        startYear: 2026,
        completeYear: 2027,
      },
    ]
    expect(
      quakeImpacts(anatolian, 7.6, retrofit, 2030).find(
        (i) => i.cityId === 'istanbul',
      )?.outcome,
    ).toBe('moderate')
  })

  it('지진을 일으키면 기록하고, 단층이 아니면 거부한다', () => {
    const r = useWorld.getState().triggerQuake('main-himalayan', 7.8, 0)
    expect(r.ok).toBe(true)
    expect(r.message.ko).toContain('카트만두')
    expect(useWorld.getState().quakes[0].impacts[0].cityId).toBe('kathmandu')
    expect(useWorld.getState().triggerQuake('tokyo', 7, 0).ok).toBe(false)
  })

  it('구조물에 쓴 예산을 기록한다', () => {
    useWorld.getState().build('seismic-retrofit', 'istanbul')
    useWorld.getState().build('sea-wall', 'tokyo')
    expect(useWorld.getState().spent).toBe(70)
  })
})
