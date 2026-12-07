// ExerciseLayer.tsx의 테스트입니다. 검사하는 주제: ExerciseLayer.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 3D 장면 검사: @react-three/test-renderer는 WebGL 없이 three.js 장면을 "객체 나무"로 만들어 줍니다. 화면을 그리지 않고도 "어떤 물체가 어디에 놓였는지"를 확인할 수 있습니다(실제 픽셀은 스토리 테스트와 E2E가 봄).
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.

import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import ReactThreeTestRenderer from '@react-three/test-renderer'
import { Matrix4, Vector3 } from 'three'
import type { InstancedMesh, LineSegments } from 'three'
import { exerciseLive, exerciseRoster } from '../../model/military/exercise'
import { militaryClock, useMilitary } from '../../model/military/store'
import { useWorld } from '../../model/world/store'
import { ExerciseLayer, LOD_DISTANCE } from './ExerciseLayer'

type Renderer = Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>

/** 카메라를 지구 가운데에서 distance만큼 떨어뜨림 */
function CameraAt({ distance }: { distance: number }) {
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    camera.position.set(0, 0, distance)
  }, [camera, distance])
  return null
}

const render = (distance = 3.7, reducedMotion = false) =>
  ReactThreeTestRenderer.create(
    <>
      <CameraAt distance={distance} />
      <ExerciseLayer reducedMotion={reducedMotion} />
    </>,
    { width: 1280, height: 800 },
  )

const instanced = (renderer: Renderer) =>
  renderer.scene
    .findAll((node) =>
      Boolean((node.instance as { isInstancedMesh?: boolean }).isInstancedMesh),
    )
    .map((node) => node.instance as InstancedMesh)

const byName = (renderer: Renderer, name: string) =>
  instanced(renderer).find((mesh) => mesh.name === name)!

const m = new Matrix4()
const scale = new Vector3()
const sizes = (mesh: InstancedMesh) =>
  Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, m)
    return scale.setFromMatrixScale(m).x
  })

/** 한 프레임에 화면 시계를 dt초 늘림 (MilitaryLayer가 하는 일) */
async function frames(renderer: Renderer, n: number, dt = 0.1) {
  for (let k = 0; k < n; k++) {
    militaryClock.t += dt
    await renderer.advanceFrames(1, dt)
  }
}

describe('ExerciseLayer', () => {
  beforeEach(() => {
    useWorld.getState().reset()
    useMilitary.setState({
      enabled: true,
      layers: {
        militarySat: true,
        civilSat: true,
        flights: true,
        fleets: true,
      },
      exercises: { korea: true, pacific: true },
    })
    militaryClock.t = 0
  })

  it('기종·함종마다 가까이용·멀리용 인스턴스 메시 한 쌍으로, 편성 수만큼 그린다', async () => {
    const renderer = await render()
    const roster = exerciseRoster(false)
    const counts = new Map<string, number>()
    for (const r of roster.flights)
      for (const a of r.aircraft) counts.set(a, (counts.get(a) ?? 0) + 1)
    for (const [type, n] of counts) {
      expect(byName(renderer, `exercise-aircraft-${type}`).count, type).toBe(n)
      expect(byName(renderer, `exercise-aircraft-far-${type}`).count).toBe(n)
    }
    expect(byName(renderer, 'exercise-ship-carrier').count).toBe(1)
    expect(byName(renderer, 'exercise-ship-destroyer').count).toBe(3)
    expect(byName(renderer, 'exercise-helo-helicopter').count).toBe(2)
    expect(byName(renderer, 'exercise-rotor').count).toBe(2)
    await renderer.unmount()
  })

  it('곡예 편대는 꼬리에 연막을 남기고, 프레임이 지나면 움직인다', async () => {
    const renderer = await render()
    await frames(renderer, 2)
    const trainers = byName(renderer, 'exercise-aircraft-trainer')
    const before = Array.from(trainers.instanceMatrix.array)
    expect(sizes(trainers).every((s) => s > 0)).toBe(true)
    const smoke = renderer.scene.find(
      (node) => node.instance.name === 'exercise-smoke',
    ).instance as LineSegments
    expect(smoke.geometry.drawRange.count).toBeGreaterThan(0)
    await frames(renderer, 5)
    expect(Array.from(trainers.instanceMatrix.array)).not.toEqual(before)
    await renderer.unmount()
  })

  it('동작 줄이기면 화면 시계가 멈춰 있는 동안 그대로', async () => {
    const renderer = await render(3.7, true)
    await renderer.advanceFrames(2, 0.1)
    const ships = byName(renderer, 'exercise-ship-carrier')
    const before = Array.from(ships.instanceMatrix.array)
    await renderer.advanceFrames(10, 0.1)
    expect(Array.from(ships.instanceMatrix.array)).toEqual(before)
    await renderer.unmount()
  })

  it('장면을 끄면 그 장면의 기체·함정을 크기 0으로 숨긴다', async () => {
    useMilitary.getState().setExercise('pacific', false)
    const renderer = await render(3.7, true)
    await renderer.advanceFrames(2, 0.1)
    expect(sizes(byName(renderer, 'exercise-ship-carrier'))).toEqual([0])
    expect(
      sizes(byName(renderer, 'exercise-aircraft-tanker')).every((s) => s === 0),
    ).toBe(true)
    expect(
      sizes(byName(renderer, 'exercise-aircraft-trainer')).every((s) => s > 0),
    ).toBe(true)
    await renderer.unmount()
  })

  it('하와이 분화 화산재가 닿으면 태평양 훈련 비행만 멈춘다 (함정은 그대로)', async () => {
    useWorld.getState().triggerEruption('kilauea', 5)
    const renderer = await render(3.7, true)
    await renderer.advanceFrames(2, 0.1)
    expect(
      sizes(byName(renderer, 'exercise-aircraft-tanker')).every((s) => s === 0),
    ).toBe(true)
    expect(sizes(byName(renderer, 'exercise-ship-carrier'))[0]).toBeGreaterThan(
      0,
    )
    expect(
      sizes(byName(renderer, 'exercise-aircraft-trainer')).every((s) => s > 0),
    ).toBe(true)
    await renderer.unmount()
  })

  it('멀리서 보면 단순 모형(LOD)으로 바꾸고 회전날개는 숨긴다', async () => {
    const near = await render(3.7)
    await frames(near, 1)
    expect(byName(near, 'exercise-aircraft-gen5').visible).toBe(true)
    expect(byName(near, 'exercise-aircraft-far-gen5').visible).toBe(false)
    await near.unmount()
    const far = await render(LOD_DISTANCE + 1)
    await frames(far, 1)
    expect(byName(far, 'exercise-aircraft-gen5').visible).toBe(false)
    expect(byName(far, 'exercise-aircraft-far-gen5').visible).toBe(true)
    expect(byName(far, 'exercise-rotor').visible).toBe(false)
    await far.unmount()
  })

  it('헬기는 갑판에서 떠 정찰하고, 그 단계를 요약용으로 남긴다', async () => {
    const renderer = await render()
    await frames(renderer, 1)
    expect(exerciseLive.helos).toHaveLength(2)
    // 갑판 8초 + 이륙 3초가 지나면 첫 헬기가 정찰 중
    await frames(renderer, 60, 0.2)
    expect(exerciseLive.helos[0]).toBe('patrol')
    await renderer.unmount()
  })
})
