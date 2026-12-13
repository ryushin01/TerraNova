// 인공위성(군사·민간)과 전투기 편대·함대를 지구 위에 그리는 층입니다. 그리는 방식은 운항 층(Traffic.tsx)과 같습니다:
// 처음에 인스턴스 메시를 만들어 두고, 매 프레임 모델이 계산한 자세를 행렬로 써 넣습니다.
// 지구가 화면에 보인 뒤에야 이 층이 올라옵니다(GlobeScene이 그렇게 정함. 첫 화면을 늦추지 않으려고).

import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  Matrix4,
  MeshStandardMaterial,
  Vector3,
} from 'three'
import type { Vec3 } from '@/shared/lib'
import {
  FLEET_GROUPS,
  FLIGHT_GROUPS,
  findUnit,
  satelliteTime,
} from '../../model/military/catalog'
import {
  DISPLAY,
  groupLine,
  groupPoses,
  orbitLine,
  satellitePose,
} from '../../model/military/motion'
import { SATELLITES } from '../../model/military/satellites'
import type { SatelliteModel } from '../../model/military/satellites'
import { exerciseLive, rotate } from '../../model/military/exercise'
import { militaryClock, useMilitary } from '../../model/military/store'
import { AIRCRAFT, FLEETS, FLIGHTS, SHIPS } from '../../model/military/units'
import type { AircraftType, ShipClass } from '../../model/military/units'
import { newPose } from '../../model/traffic/motion'
import type { Pose } from '../../model/traffic/motion'
import { swapCustomModels } from './customModels'
import { buildAircraft, buildSatellite, buildShip } from './militaryModels'

/** 위성 모형의 길이(지구 반지름 1 기준). 실제 크기와 상관없이 보이도록 크게 잡았습니다 */
const SAT_SIZE: Record<SatelliteModel, number> = {
  station: 0.045,
  telescope: 0.03,
  bus: 0.028,
  geo: 0.034,
  recon: 0.03,
  nav: 0.03,
}
/** 고른 개체의 궤도·경로 선을 그리는 점의 수 */
const LINE_POINTS = 160

/** 카메라 거리 → 크기 배율(운항 모형과 같은 식) */
const zoomScale = (distance: number) =>
  Math.min(1.6, Math.max(0.45, (distance - 1) / 2.7))

/** 개체 하나의 자리: 어느 인스턴스 메시의 몇 번째 칸인지 */
type Slot = { mesh: InstancedMesh; index: number }

/** 그리는 데 필요한 three.js 객체를 모두 만듭니다 */
function createAssets() {
  // 운항 모형과 "똑같은 설정"의 재질입니다. 설정이 같으면 three.js가 이미 컴파일한 셰이더 프로그램을 다시 씁니다.
  // 새 설정이면 셰이더를 새로 컴파일하는데, 소프트웨어 WebGL(CI·저사양)에서는 그것이 몇 초씩 걸려 화면이 멈춥니다
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.6,
    metalness: 0.15,
    emissive: new Color('#0d2236'),
    emissiveIntensity: 0.6,
    side: DoubleSide,
  })
  const meshes: InstancedMesh[] = []
  const hidden = new Matrix4().makeScale(0, 0, 0)
  // 같은 종류끼리 인스턴스 메시 하나로 묶습니다. 종류 목록(keys)을 받아 종류마다 수를 세어 메시를 만들고,
  // 개체마다 "어느 메시의 몇 번째 칸"을 돌려줍니다. 제네릭 <TKey>로 위성·항공기·함선 종류에 같은 함수를 씁니다
  function pool<TKey extends string>(
    keys: TKey[],
    build: (k: TKey) => BufferGeometry,
    prefix: string,
  ) {
    const counts = new Map<TKey, number>()
    for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1)
    const byKind = new Map<TKey, InstancedMesh>()
    for (const [k, n] of counts) {
      const mesh = new InstancedMesh(build(k), material, n)
      mesh.name = `${prefix}-${k}`
      // models/ 폴더에 종류 이름(예: gen5.glb)의 glTF가 있으면 도형을 바꿔 끼웁니다(customModels.ts)
      mesh.userData.modelKey = k
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      for (let i = 0; i < n; i++) mesh.setMatrixAt(i, hidden)
      byKind.set(k, mesh)
      meshes.push(mesh)
    }
    const used = new Map<TKey, number>()
    return keys.map((k): Slot => {
      const index = used.get(k) ?? 0
      used.set(k, index + 1)
      const mesh = byKind.get(k)
      // 있을 수 없는 경우지만 타입상 undefined일 수 있어 확인합니다(오류로 바로 드러나게)
      if (!mesh) throw new Error(k)
      return { mesh, index }
    })
  }
  const satSlots = pool(
    SATELLITES.map((s) => s.model),
    buildSatellite,
    'satellite',
  )
  const airSlots = pool<AircraftType>(
    FLIGHTS.flatMap((f) => f.aircraft),
    buildAircraft,
    'aircraft',
  )
  const seaSlots = pool<ShipClass>(
    FLEETS.flatMap((f) => f.ships.map((s) => s.ship)),
    buildShip,
    'ship',
  )
  // 고른 개체의 궤도·경로를 그리는 선 하나
  const positions = new Float32Array(LINE_POINTS * 3)
  // 선 색은 정점 색으로 줍니다(운항 꼬리 선과 같은 셰이더를 쓰게 되어 새로 컴파일하지 않음)
  const colors = new Float32Array(LINE_POINTS * 4)
  for (let k = 0; k < LINE_POINTS; k++) colors.set([0, 0.63, 1, 0.8], k * 4)
  const lineGeometry = new BufferGeometry()
  lineGeometry.setAttribute(
    'position',
    new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage),
  )
  lineGeometry.setAttribute('color', new BufferAttribute(colors, 4))
  lineGeometry.setDrawRange(0, 0)
  const lineMaterial = new LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  })
  const line = new Line(lineGeometry, lineMaterial)
  line.name = 'military-selected-track'
  line.frustumCulled = false

  return {
    meshes,
    satSlots,
    airSlots,
    seaSlots,
    line,
    linePoints: Array.from({ length: LINE_POINTS }, (): Vec3 => [0, 0, 0]),
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose()
        mesh.dispose()
      }
      material.dispose()
      lineGeometry.dispose()
      lineMaterial.dispose()
    },
  }
}

// place가 쓰는 임시 행렬·벡터
const matrix = new Matrix4()
const xAxis = new Vector3()
const yAxis = new Vector3()
const zAxis = new Vector3()
const sized = new Vector3()

/** 자세를 행렬로 바꿔 그 칸에 써 넣습니다. 크기가 0이면(종류를 꺼 둠) 크기 0 행렬로 숨깁니다 */
function place(slot: Slot, pose: Pose, size: number) {
  if (size <= 0) {
    slot.mesh.setMatrixAt(slot.index, matrix.makeScale(0, 0, 0))
    return
  }
  yAxis.fromArray(pose.up)
  zAxis.fromArray(pose.forward)
  xAxis.crossVectors(yAxis, zAxis)
  matrix.makeBasis(xAxis, yAxis, zAxis).scale(sized.set(size, size, size))
  matrix.setPosition(pose.position[0], pose.position[1], pose.position[2])
  slot.mesh.setMatrixAt(slot.index, matrix)
}

/** 위성·군사 층. 계산은 실제 단위이고, 시간 압축·대형 간격·모형 크기·위성 고도 눈금은 model/military/motion.ts의 DISPLAY를 따릅니다 */
export function MilitaryLayer({ reducedMotion }: { reducedMotion: boolean }) {
  const assets = useMemo(() => createAssets(), [])
  useEffect(() => () => assets.dispose(), [assets])
  // models/ 폴더의 glTF로 모형을 바꿔 끼웁니다(없거나 망가지면 코드 모형 그대로)
  useEffect(() => swapCustomModels(assets.meshes), [assets])
  // 올라오자마자 한 번 그리기를 요청합니다. 첫 그리기에서 버퍼를 GPU에 올리는 일을 미리 해 두어, 사용자의 조작과 겹치지 않게 합니다
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => invalidate(), [invalidate])
  // 계산용 임시 자세들(대형의 자리 수만큼 8개와, 위성용 1개)
  const poses = useMemo(() => Array.from({ length: 8 }, newPose), [])
  const pose = useMemo(() => newPose(), [])

  useFrame(({ camera }, delta) => {
    // 화면 시계를 진행(동작 줄이기면 멈춤). 한 프레임에 0.1초까지만 진행해, 쉬다가 다시 그릴 때 훌쩍 건너뛰지 않게 합니다
    if (!reducedMotion) militaryClock.t += Math.min(delta, 0.1)
    const t = militaryClock.t
    // 상태는 구독하지 않고 직접 읽습니다(체크 상자를 바꿔도 이 컴포넌트를 다시 그릴 필요가 없음)
    const { layers, selectedId, exercises } = useMilitary.getState()
    const zoom = zoomScale(camera.position.length())

    // 위성: 실제 궤도 계산으로 자세를 구해 놓습니다. 꺼 둔 종류는 크기 0
    SATELLITES.forEach((sat, k) => {
      const on = sat.use === 'military' ? layers.militarySat : layers.civilSat
      satellitePose(sat, satelliteTime(t), pose)
      place(assets.satSlots[k], pose, on ? SAT_SIZE[sat.model] * zoom : 0)
    })

    // 편대: 대형의 자리마다 자세를 구해 놓습니다. a는 모든 편대의 기체를 이어 센 번호
    let a = 0
    FLIGHTS.forEach((flight, g) => {
      const n = groupPoses(FLIGHT_GROUPS[g], t, poses)
      for (let k = 0; k < n; k++) {
        const size =
          AIRCRAFT[flight.aircraft[k]].lengthM * DISPLAY.modelPerMeter.air
        place(assets.airSlots[a++], poses[k], layers.flights ? size * zoom : 0)
      }
    })

    // 함대도 같은 방식
    let s = 0
    FLEETS.forEach((fleet, g) => {
      const n = groupPoses(FLEET_GROUPS[g], t, poses)
      for (let k = 0; k < n; k++) {
        const size =
          SHIPS[fleet.ships[k].ship].lengthM * DISPLAY.modelPerMeter.sea
        place(assets.seaSlots[s++], poses[k], layers.fleets ? size * zoom : 0)
      }
    })

    for (const mesh of assets.meshes) mesh.instanceMatrix.needsUpdate = true

    // 고른 개체의 궤도(위성) 또는 훈련 경로(편대·함대)를 선으로 그립니다. 그 종류나 훈련 장면을 꺼 두었으면 그리지 않습니다
    const unit = findUnit(selectedId)
    const visible = unit
      ? layers[unit.layer] && (!unit.exercise || exercises[unit.exercise])
      : false
    let count = 0
    if (unit && visible)
      count =
        unit.kind === 'satellite'
          ? orbitLine(unit.satellite, satelliteTime(t), assets.linePoints)
          : groupLine(unit.group, assets.linePoints)
    // 태풍을 피해 옮긴 훈련 장면이면 경로 선도 같은 회전으로 옮김
    if (unit?.exercise)
      for (let k = 0; k < count; k++)
        rotate(assets.linePoints[k], exerciseLive.shift[unit.exercise])
    const attr = assets.line.geometry.getAttribute('position')
    for (let k = 0; k < count; k++) attr.setXYZ(k, ...assets.linePoints[k])
    attr.needsUpdate = true
    // 채운 점까지만 그림(0이면 선이 안 보임)
    assets.line.geometry.setDrawRange(0, count)
  })

  return (
    <group name="military">
      {assets.meshes.map((mesh) => (
        <primitive key={mesh.name} object={mesh} />
      ))}
      <primitive object={assets.line} />
    </group>
  )
}
