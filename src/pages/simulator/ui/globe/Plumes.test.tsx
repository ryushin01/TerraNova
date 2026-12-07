// Plumes.tsx의 테스트입니다. 검사하는 주제: Plumes.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 3D 장면 검사: @react-three/test-renderer는 WebGL 없이 three.js 장면을 "객체 나무"로 만들어 줍니다. 화면을 그리지 않고도 "어떤 물체가 어디에 놓였는지"를 확인할 수 있습니다(실제 픽셀은 스토리 테스트와 E2E가 봄).
// toBeCloseTo: 소수 계산은 오차가 있어(0.1 + 0.2 ≠ 0.3) 정확히 같은지가 아니라 "충분히 가까운지"를 봅니다.

import ReactThreeTestRenderer from '@react-three/test-renderer'
import type { Mesh } from 'three'
import type { PlumeInput } from '../../model/planet'
import { Plumes } from './Plumes'

const at = (kind: PlumeInput['kind'], age: number, size = 0.5): PlumeInput => ({
  id: `${kind}-${age}`,
  kind,
  center: [0, 1, 0],
  age,
  size,
})

async function meshes(plume: PlumeInput) {
  const renderer = await ReactThreeTestRenderer.create(
    <Plumes plumes={[plume]} />,
  )
  const found = renderer.scene.findAll((node) => node.type === 'Mesh')
  await renderer.unmount()
  return found.map((node) => node.instance as Mesh)
}

describe('Plumes', () => {
  it('분출 지점의 지표 바로 위에 놓인다', async () => {
    const renderer = await ReactThreeTestRenderer.create(
      <Plumes plumes={[at('volcano', 2)]} />,
    )
    const [group] = renderer.scene.children[0].children
    expect(group.instance.position.length()).toBeCloseTo(1.004)
    await renderer.unmount()
  })

  it('화산 분출 기둥은 기둥·화산재·분화구 고리로 그리고, 시간이 지나면 사라진다', async () => {
    expect(await meshes(at('volcano', 2))).toHaveLength(3)
    expect(await meshes(at('volcano', 25))).toHaveLength(0)
  })

  it('소행성 충돌은 처음에만 섬광이 있고 25초 뒤 사라진다', async () => {
    expect(await meshes(at('impact', 0.5))).toHaveLength(4)
    expect(await meshes(at('impact', 3))).toHaveLength(3)
    expect(await meshes(at('impact', 30))).toHaveLength(0)
  })

  it('지진파 고리는 시간차를 두고 퍼지고, 흔들림 범위는 12초 뒤 사라진다', async () => {
    // 1초: 고리 2개(0초·0.8초 출발) + 흔들림 범위 원·테두리
    expect(await meshes(at('quake', 1, 0.02))).toHaveLength(4)
    // 3초: 고리 3개 + 범위 2개
    expect(await meshes(at('quake', 3, 0.02))).toHaveLength(5)
    expect(await meshes(at('quake', 13, 0.02))).toHaveLength(0)
  })

  it('크기가 바뀌어도 도형을 새로 만들지 않고 정점만 고친다', async () => {
    const quake = (age: number): PlumeInput => ({
      ...at('quake', age, 0.02),
      id: 'q',
    })
    const renderer = await ReactThreeTestRenderer.create(
      <Plumes plumes={[quake(1)]} />,
    )
    // 첫 번째 지진파 고리: 1초에 반지름 0.3 × (1 / 3.5)
    const firstRing = () =>
      (
        renderer.scene.findAll((node) => node.type === 'Mesh')[0]
          .instance as Mesh
      ).geometry
    const before = firstRing()
    expect(before.boundingSphere?.radius).toBeCloseTo(0.3 / 3.5 + 0.002, 4)
    await renderer.update(<Plumes plumes={[quake(2)]} />)
    expect(firstRing()).toBe(before)
    expect(before.boundingSphere?.radius).toBeCloseTo(
      (0.3 * 2) / 3.5 + 0.002,
      4,
    )
    await renderer.unmount()
  })
})
