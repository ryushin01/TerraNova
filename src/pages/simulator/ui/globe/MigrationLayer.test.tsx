// MigrationLayer.tsx의 테스트입니다. 검사하는 주제: MigrationArcs.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 3D 장면 검사: @react-three/test-renderer는 WebGL 없이 three.js 장면을 "객체 나무"로 만들어 줍니다. 화면을 그리지 않고도 "어떤 물체가 어디에 놓였는지"를 확인할 수 있습니다(실제 픽셀은 스토리 테스트와 E2E가 봄).

import ReactThreeTestRenderer from '@react-three/test-renderer'
import type { BufferGeometry, LineSegments, Points } from 'three'
import { Vector3 } from 'three'
import type { MigrationFlow } from '../../model/migration/flows'
import { flowArc } from '../../model/migration/arcs'
import { getSite } from '../../model/site/data'
import { ARC_SEGMENTS, MigrationArcs, particleCount } from './MigrationLayer'

const flows: MigrationFlow[] = [
  { from: 'dhaka', to: 'kolkata', millions: 12, kind: 'sea' },
  { from: 'tokyo', to: 'osaka', millions: 0.4, kind: 'disaster' },
]

describe('MigrationArcs', () => {
  it('흐름마다 호 하나와 옮겨 가는 인구에 따른 점들을 그린다', async () => {
    const renderer = await ReactThreeTestRenderer.create(
      <MigrationArcs flows={flows} reducedMotion />,
    )
    const group = renderer.scene.findByProps({ name: 'migration' })
    const lines = group.findByType('LineSegments').instance as LineSegments
    const points = group.findByType('Points').instance as Points
    const count = (g: BufferGeometry) => g.getAttribute('position').count
    expect(count(lines.geometry)).toBe(flows.length * ARC_SEGMENTS * 2)
    expect(count(points.geometry)).toBe(particleCount(12) + particleCount(0.4))
    expect(particleCount(12)).toBeGreaterThan(particleCount(0.4))
    // 동작 줄이기면 점은 호 가운데에 멈춰 있음
    const middle = flowArc(
      getSite('dhaka')!,
      getSite('kolkata')!,
      ARC_SEGMENTS,
    )[ARC_SEGMENTS / 2]
    const first = new Vector3().fromBufferAttribute(
      points.geometry.getAttribute('position'),
      0,
    )
    expect(first.distanceTo(new Vector3(...middle))).toBeLessThan(1e-6)
    await renderer.unmount()
  })
})
