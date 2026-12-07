// StructureModels.tsx의 테스트입니다. 검사하는 주제: StructureModels.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 3D 장면 검사: @react-three/test-renderer는 WebGL 없이 three.js 장면을 "객체 나무"로 만들어 줍니다. 화면을 그리지 않고도 "어떤 물체가 어디에 놓였는지"를 확인할 수 있습니다(실제 픽셀은 스토리 테스트와 E2E가 봄).
// toBeCloseTo: 소수 계산은 오차가 있어(0.1 + 0.2 ≠ 0.3) 정확히 같은지가 아니라 "충분히 가까운지"를 봅니다.

import ReactThreeTestRenderer from '@react-three/test-renderer'
import type { Mesh, MeshStandardMaterial } from 'three'
import { getSite } from '../../model/site/data'
import type { BuiltStructure } from '../../model/structure/types'
import { StructureModels } from './StructureModels'

const built = (
  kind: BuiltStructure['kind'],
  siteId: string,
): BuiltStructure => ({
  id: `${kind}-${siteId}`,
  kind,
  siteId,
  startYear: 2026,
  completeYear: 2030,
})

async function render(
  structures: BuiltStructure[],
  activeIds: string[] = [],
  withSun = false,
) {
  return ReactThreeTestRenderer.create(
    <>
      {withSun ? <group name="sun-light" position={[10, 0, 0]} /> : null}
      <StructureModels
        structures={structures}
        activeIds={activeIds}
        locate={getSite}
      />
    </>,
  )
}

const geometries = (
  renderer: Awaited<ReturnType<typeof render>>,
  type: string,
) =>
  renderer.scene.findAll(
    (node) =>
      node.type === 'Mesh' && (node.instance as Mesh).geometry.type === type,
  )

describe('StructureModels', () => {
  it('도시 구조물은 그 도시 지표면 위에 놓인다', async () => {
    const renderer = await render([built('sea-wall', 'tokyo')])
    const [ring] = geometries(renderer, 'TorusGeometry')
    const group = ring.parent!
    expect(group.instance.position.length()).toBeCloseTo(1.003)
    await renderer.unmount()
  })

  it('완공 전에는 주황, 가동 중에는 하늘색이다', async () => {
    const wall = built('sea-wall', 'tokyo')
    const color = async (activeIds: string[]) => {
      const renderer = await render([wall], activeIds)
      const [ring] = geometries(renderer, 'TorusGeometry')
      const hex = (
        (ring.instance as Mesh).material as MeshStandardMaterial
      ).color.getHexString()
      await renderer.unmount()
      return hex
    }
    expect(await color([])).toBe('fc6a18')
    expect(await color([wall.id])).toBe('00a1ff')
  })

  it('없는 지점이나 위치가 없는 정책은 지표면에 그리지 않는다', async () => {
    const renderer = await render([
      built('sea-wall', 'nowhere'),
      built('carbon-capture', 'global'),
      built('renewable-transition', 'global'),
    ])
    expect(renderer.scene.findAll((node) => node.type === 'Mesh')).toHaveLength(
      0,
    )
    await renderer.unmount()
  })

  it('우주 차양은 태양 쪽 지구 밖에 떠 있다', async () => {
    const renderer = await render([built('solar-shade', 'orbit')], [], true)
    await renderer.advanceFrames(1, 0.016)
    const [shade] = geometries(renderer, 'CircleGeometry')
    const position = shade.parent!.instance.position
    expect(position.x).toBeCloseTo(1.9)
    expect(Math.abs(position.y) + Math.abs(position.z)).toBeCloseTo(0)
    await renderer.unmount()
  })

  it('행성 방위 요격 위성 4기가 궤도를 돈다', async () => {
    const renderer = await render([built('planetary-defense', 'orbit')])
    const satellites = geometries(renderer, 'OctahedronGeometry')
    expect(satellites).toHaveLength(4)
    expect(satellites[0].instance.position.length()).toBeCloseTo(1.35)
    const orbit = satellites[0].parent!.instance
    const before = orbit.rotation.y
    await renderer.advanceFrames(10, 0.1)
    expect(orbit.rotation.y - before).toBeCloseTo(0.25)
    await renderer.unmount()
  })

  it('우주 기상 감시 위성은 태양 쪽, 차양보다 가까운 곳에 떠 있다', async () => {
    const renderer = await render(
      [built('space-weather-shield', 'orbit')],
      [],
      true,
    )
    await renderer.advanceFrames(1, 0.016)
    const boxes = geometries(renderer, 'BoxGeometry')
    // 몸체 1개 + 태양 전지판 2개
    expect(boxes).toHaveLength(3)
    const position = boxes[0].parent!.instance.position
    expect(position.x).toBeCloseTo(1.6)
    expect(position.y).toBeCloseTo(0.22)
    await renderer.unmount()
  })
})
