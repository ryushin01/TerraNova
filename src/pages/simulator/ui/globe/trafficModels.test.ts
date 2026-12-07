// trafficModels.ts의 테스트입니다. 검사하는 주제: 대형 항공기 모형.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).

import type { BufferGeometry } from 'three'
import { buildModel } from './trafficModels'
import type { ModelKind } from './trafficModels'

const bounds = (g: BufferGeometry) => {
  g.computeBoundingBox()
  const box = g.boundingBox
  if (!box) throw new Error('범위 없음')
  return box
}

/** 날개 밑(y < 0) 엔진처럼 짧은 원기둥 개수 대신, 날개 밑 정점이 있는 좌우 위치 수 */
const engineSpots = (g: BufferGeometry) => {
  const p = g.getAttribute('position')
  const xs = new Set<number>()
  for (let i = 0; i < p.count; i++)
    if (Math.abs(p.getX(i)) > 0.1 && p.getZ(i) > -0.1 && p.getZ(i) < 0.15)
      xs.add(Math.round(p.getX(i) * 20))
  return xs.size
}

describe('대형 항공기 모형', () => {
  const kinds: ModelKind[] = [
    'airliner',
    'superjumbo',
    'freighter',
    'heavylift',
  ]

  it('모두 길이 약 1, 정점 색이 있고 서로 실루엣이 다르다', () => {
    const signatures = kinds.map((kind) => {
      const g = buildModel(kind)
      const box = bounds(g)
      expect(box.max.z - box.min.z, kind).toBeGreaterThan(0.9)
      expect(box.max.z - box.min.z, kind).toBeLessThan(1.2)
      expect(g.getAttribute('color')).toBeDefined()
      return `${g.getAttribute('position').count}:${(box.max.y - box.min.y).toFixed(3)}`
    })
    expect(new Set(signatures).size).toBe(kinds.length)
  })

  it('A380급은 2층 객실이라 보통 여객기보다 동체가 높고, 747 화물기급은 앞쪽 위로 혹이 솟음', () => {
    const hump = (g: BufferGeometry) => {
      const p = g.getAttribute('position')
      let top = -1
      for (let i = 0; i < p.count; i++)
        if (p.getZ(i) > 0.2 && Math.abs(p.getX(i)) < 0.05)
          top = Math.max(top, p.getY(i))
      return top
    }
    expect(hump(buildModel('superjumbo'))).toBeGreaterThan(
      hump(buildModel('airliner')),
    )
    expect(hump(buildModel('freighter'))).toBeGreaterThan(
      hump(buildModel('airliner')),
    )
  })

  it('An-225급은 보통 여객기보다 엔진 자리가 많다', () => {
    expect(engineSpots(buildModel('heavylift'))).toBeGreaterThan(
      engineSpots(buildModel('airliner')),
    )
  })
})
