// TodayLayer.tsx의 테스트입니다. 검사하는 주제: TodayLayer.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 3D 장면 검사: @react-three/test-renderer는 WebGL 없이 three.js 장면을 "객체 나무"로 만들어 줍니다. 화면을 그리지 않고도 "어떤 물체가 어디에 놓였는지"를 확인할 수 있습니다(실제 픽셀은 스토리 테스트와 E2E가 봄).
// toBeCloseTo: 소수 계산은 오차가 있어(0.1 + 0.2 ≠ 0.3) 정확히 같은지가 아니라 "충분히 가까운지"를 봅니다.

import ReactThreeTestRenderer from '@react-three/test-renderer'
import { Color, Matrix4, Quaternion, Vector3 } from 'three'
import type { InstancedMesh } from 'three'
import type { TodayQuake } from '../../model/today/today'
import { TodayLayer, quakeSize } from './TodayLayer'

const quake = (
  id: string,
  mag: number,
  time: number,
  lat = 0,
  lon = 0,
): TodayQuake => ({
  id,
  time,
  mag,
  depthKm: 10,
  lat,
  lon,
  place: id,
  tsunami: false,
})

describe('TodayLayer', () => {
  const now = Date.parse('2026-11-20T21:00:00Z')

  it('지진마다 지구 표면에 점 하나, 규모가 클수록 크게, 최근 24시간은 다른 색', async () => {
    const quakes = [
      quake('recent', 6.6, now - 3_600_000, -6.02, 131.46),
      quake('old', 4.6, now - 5 * 86_400_000, 35, 139),
    ]
    const renderer = await ReactThreeTestRenderer.create(
      <TodayLayer quakes={quakes} now={now} />,
    )
    const mesh = renderer.scene.findByProps({ name: 'today-quakes' })
      .instance as InstancedMesh
    expect(mesh.count).toBe(2)
    const at = (i: number) => {
      const m = new Matrix4()
      mesh.getMatrixAt(i, m)
      const position = new Vector3()
      const scale = new Vector3()
      m.decompose(position, new Quaternion(), scale)
      return { position, scale }
    }
    // 표면 바로 위 (반지름 1보다 조금 큼)
    expect(at(0).position.length()).toBeGreaterThan(1)
    expect(at(0).position.length()).toBeLessThan(1.01)
    expect(at(0).scale.x).toBeCloseTo(quakeSize(6.6))
    expect(quakeSize(6.6)).toBeGreaterThan(quakeSize(4.6))
    const color = (i: number) => {
      const c = new Color()
      mesh.getColorAt(i, c)
      return c.getHexString()
    }
    expect(color(0)).not.toBe(color(1))
    await renderer.unmount()
  })
})
