import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  Vector3,
} from 'three'
import { kmToRadians, latLonToVector3 } from '@/shared/lib'
import type { Vec3 } from '@/shared/lib'
import {
  EXERCISE_COMPACT_WIDTH,
  EXERCISES,
  EXERCISE_IDS,
  exerciseConditions,
  exerciseLive,
  exerciseRoster,
  flightHold,
  heloOffset,
  newHelo,
  newHeloOffset,
  rotate,
  rotationBetween,
  stepHelo,
  sunDirection,
} from '../../model/military/exercise'
import type {
  ExerciseCondition,
  ExerciseId,
  HeloState,
  Roster,
} from '../../model/military/exercise'
import { DISPLAY, SEA_RADIUS, groupPoses } from '../../model/military/motion'
import { militaryClock, useMilitary } from '../../model/military/store'
import { AIRCRAFT, SHIPS } from '../../model/military/units'
import type { AircraftType, ShipClass } from '../../model/military/units'
import { trafficConditions } from '../../model/traffic/disruption'
import { newPose } from '../../model/traffic/motion'
import type { Pose } from '../../model/traffic/motion'
import { useWorld } from '../../model/world/store'
import {
  buildAircraft,
  buildFarAircraft,
  buildFarShip,
  buildRotor,
  buildShip,
} from './militaryModels'

/** 카메라가 이보다 멀면(지구 반지름 1 기준) 단순 모형으로 그리고 연막을 줄임 */
export const LOD_DISTANCE = 4.6
/** 연막: 기체마다 지난 자리 점 수와 간격(화면 초) */
const SMOKE = { points: 14, compactPoints: 8, step: 0.45 }
const SMOKE_COLOR: Vec3 = [0.95, 0.97, 1]
/** 운항 조건을 다시 보는 간격 (ms) */
const CHECK_MS = 250
/** 비행 중단·재개 때 사라지고 나타나는 시간, 훈련 공역을 옮기는 시간 (실제 초) */
const FADE_S = 1.5
const SHIFT_S = 2
/** 헬기: 비행 고도(갑판 위, 지구 반지름 1 기준), 크기, 회전날개 속도(라디안/화면 초) */
const HELO_HEIGHT = 0.006
const HELO_FLY_SCALE = 0.5
const ROTOR_RATE = 18

/** 카메라 거리 → 크기 배율 (운항·위성 모형과 같은 식) */
const zoomScale = (distance: number) =>
  Math.min(1.6, Math.max(0.45, (distance - 1) / 2.7))

interface Slot {
  near: InstancedMesh
  far: InstancedMesh | null
  index: number
}

function createAssets(roster: Roster, compact: boolean) {
  // 운항·위성 모형과 같은 설정이라 셰이더를 새로 컴파일하지 않음
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.6,
    metalness: 0.15,
    emissive: new Color('#0d2236'),
    emissiveIntensity: 0.6,
    side: DoubleSide,
  })
  const meshes: InstancedMesh[] = []
  const nearMeshes: InstancedMesh[] = []
  const farMeshes: InstancedMesh[] = []
  const hidden = new Matrix4().makeScale(0, 0, 0)
  const instanced = (geometry: BufferGeometry, n: number, name: string) => {
    const mesh = new InstancedMesh(geometry, material, n)
    mesh.name = name
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, hidden)
    meshes.push(mesh)
    return mesh
  }
  /** 같은 종류끼리 가까이용·멀리용 인스턴스 메시 한 쌍 */
  function pool<TKey extends string>(
    keys: TKey[],
    near: (k: TKey) => BufferGeometry,
    far: ((k: TKey) => BufferGeometry) | null,
    prefix: string,
  ): Slot[] {
    const counts = new Map<TKey, number>()
    for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1)
    const byKind = new Map<TKey, Omit<Slot, 'index'>>()
    for (const [k, n] of counts) {
      const pair = {
        near: instanced(near(k), n, `exercise-${prefix}-${k}`),
        far: far ? instanced(far(k), n, `exercise-${prefix}-far-${k}`) : null,
      }
      nearMeshes.push(pair.near)
      if (pair.far) farMeshes.push(pair.far)
      byKind.set(k, pair)
    }
    const used = new Map<TKey, number>()
    return keys.map((k): Slot => {
      const index = used.get(k) ?? 0
      used.set(k, index + 1)
      const pair = byKind.get(k)
      if (!pair) throw new Error(k)
      return { ...pair, index }
    })
  }

  const airKeys: AircraftType[] = roster.flights.flatMap((r) => r.aircraft)
  const airSlots = pool(airKeys, buildAircraft, buildFarAircraft, 'aircraft')
  const shipKeys: ShipClass[] = roster.fleets.flatMap((r) =>
    r.fleet.ships.map((s) => s.ship),
  )
  const seaSlots = pool(shipKeys, buildShip, buildFarShip, 'ship')
  const heloCount = roster.fleets.reduce((n, r) => n + r.helicopters, 0)
  const heloKeys: AircraftType[] = Array.from(
    { length: heloCount },
    (): AircraftType => 'helicopter',
  )
  const heloSlots = pool(heloKeys, buildAircraft, buildFarAircraft, 'helo')
  const rotor =
    heloCount > 0 ? instanced(buildRotor(), heloCount, 'exercise-rotor') : null
  if (rotor) nearMeshes.push(rotor)

  // 연막: 머리는 진하고 끝으로 갈수록 투명한 선(운항 꼬리와 같은 셰이더)과 연기 덩어리 점
  const smokePoints = compact ? SMOKE.compactPoints : SMOKE.points
  const smokers = roster.flights
    .filter((r) => r.flight.smoke)
    .reduce((n, r) => n + r.aircraft.length, 0)
  const segments = smokers * (smokePoints - 1)
  const linePositions = new Float32Array(segments * 6)
  const lineColors = new Float32Array(segments * 8)
  const lineGeometry = new BufferGeometry()
  lineGeometry.setAttribute(
    'position',
    new BufferAttribute(linePositions, 3).setUsage(DynamicDrawUsage),
  )
  lineGeometry.setAttribute(
    'color',
    new BufferAttribute(lineColors, 4).setUsage(DynamicDrawUsage),
  )
  lineGeometry.setDrawRange(0, 0)
  const lineMaterial = new LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  })
  const smoke = new LineSegments(lineGeometry, lineMaterial)
  smoke.name = 'exercise-smoke'
  smoke.frustumCulled = false
  smoke.renderOrder = 2

  const puffPositions = new Float32Array(smokers * smokePoints * 3)
  const puffColors = new Float32Array(smokers * smokePoints * 4)
  const puffGeometry = new BufferGeometry()
  puffGeometry.setAttribute(
    'position',
    new BufferAttribute(puffPositions, 3).setUsage(DynamicDrawUsage),
  )
  puffGeometry.setAttribute(
    'color',
    new BufferAttribute(puffColors, 4).setUsage(DynamicDrawUsage),
  )
  puffGeometry.setDrawRange(0, 0)
  // 밤 불빛 점과 같은 설정(크기만 다름)이라 셰이더를 새로 만들지 않음
  const puffMaterial = new PointsMaterial({
    size: 5,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  })
  const puffs = new Points(puffGeometry, puffMaterial)
  puffs.name = 'exercise-smoke-puffs'
  puffs.frustumCulled = false
  puffs.renderOrder = 2

  return {
    meshes,
    nearMeshes,
    farMeshes,
    airSlots,
    seaSlots,
    heloSlots,
    rotor,
    smoke,
    puffs,
    smokePoints,
    linePositions,
    lineColors,
    puffPositions,
    puffColors,
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose()
        mesh.dispose()
      }
      material.dispose()
      lineGeometry.dispose()
      lineMaterial.dispose()
      puffGeometry.dispose()
      puffMaterial.dispose()
    },
  }
}

const vec = (): Vec3 => [0, 0, 0]

const matrix = new Matrix4()
const spare = new Vector3()
const xAxis = new Vector3()
const yAxis = new Vector3()
const zAxis = new Vector3()
const sized = new Vector3()

/** 자세 → 행렬 (앞쪽 +Z, 위쪽 +Y). spin은 위쪽 축 둘레로 더 돌림(회전날개) */
function place(
  mesh: InstancedMesh,
  index: number,
  pose: Pose,
  size: number,
  spin = 0,
) {
  if (size <= 0) {
    mesh.setMatrixAt(index, matrix.makeScale(0, 0, 0))
    return
  }
  yAxis.fromArray(pose.up)
  zAxis.fromArray(pose.forward)
  xAxis.crossVectors(yAxis, zAxis)
  if (spin) {
    const c = Math.cos(spin)
    const s = Math.sin(spin)
    spare.copy(xAxis)
    xAxis.multiplyScalar(c).addScaledVector(zAxis, -s)
    zAxis.multiplyScalar(c).addScaledVector(spare, s)
  }
  matrix.makeBasis(xAxis, yAxis, zAxis).scale(sized.set(size, size, size))
  matrix.setPosition(pose.position[0], pose.position[1], pose.position[2])
  mesh.setMatrixAt(index, matrix)
}

function placeSlot(slot: Slot, pose: Pose, size: number, far: boolean) {
  place(far && slot.far ? slot.far : slot.near, slot.index, pose, size)
}

/** 자세 전체를 같은 회전으로 옮김 (태풍 우회) */
function rotatePose(pose: Pose, shift: { axis: Vec3; angle: number }) {
  if (shift.angle === 0) return
  rotate(pose.position, shift)
  rotate(pose.up, shift)
  rotate(pose.forward, shift)
}

const BASE_CENTER: Record<ExerciseId, Vec3> = {
  korea: latLonToVector3(EXERCISES.korea.center),
  pacific: latLonToVector3(EXERCISES.pacific.center),
}

interface LiveState {
  lastT: number
  checkAt: number
  conditions: Record<ExerciseId, ExerciseCondition> | null
  visible: number[]
  helos: HeloState[][]
  center: Record<ExerciseId, Vec3>
}

function createLive(roster: Roster): LiveState {
  return {
    lastT: militaryClock.t,
    checkAt: 0,
    conditions: null,
    visible: roster.flights.map(() => 1),
    helos: roster.fleets.map((r) =>
      Array.from({ length: r.helicopters }, (_, k) => newHelo(k)),
    ),
    center: {
      korea: [...BASE_CENTER.korea],
      pacific: [...BASE_CENTER.pacific],
    },
  }
}

/** 지금 훈련 조건 (운항과 같은 재해 구역, 시뮬레이션 시각의 낮밤) */
function currentConditions(nowMs: number) {
  const world = useWorld.getState()
  return exerciseConditions(
    trafficConditions(world, nowMs),
    sunDirection(world),
  )
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3, out: Vec3): Vec3 => {
  const x = a[1] * b[2] - a[2] * b[1]
  const y = a[2] * b[0] - a[0] * b[2]
  const z = a[0] * b[1] - a[1] * b[0]
  out[0] = x
  out[1] = y
  out[2] = z
  return out
}
function normalize(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  v[0] /= l
  v[1] /= l
  v[2] /= l
  return v
}

/**
 * 훈련 장면(대한민국 상공 편대 비행·태평양 연합 훈련). 계산은 model/military/exercise이고,
 * 종류마다 인스턴스 메시 하나(가까이용·멀리용 한 쌍)로 그립니다. 작은 화면은 기체 수와 연막을 줄입니다.
 */
export function ExerciseLayer({ reducedMotion }: { reducedMotion: boolean }) {
  const width = useThree((s) => s.size.width)
  const compact = width > 0 && width < EXERCISE_COMPACT_WIDTH
  const roster = exerciseRoster(compact)
  const assets = useMemo(() => createAssets(roster, compact), [roster, compact])
  useEffect(() => () => assets.dispose(), [assets])
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => invalidate(), [invalidate])

  const live = useMemo(() => createLive(roster), [roster])
  const scratch = useMemo(
    () => ({
      poses: Array.from({ length: 10 }, newPose),
      history: Array.from({ length: 10 }, newPose),
      trail: Array.from({ length: 10 }, () =>
        Array.from({ length: SMOKE.points }, vec),
      ),
      pose: newPose(),
      offset: newHeloOffset(),
      right: vec(),
      deck: vec(),
    }),
    [],
  )

  useFrame(({ camera }, delta) => {
    const state = live
    const t = militaryClock.t
    const dt = Math.max(0, Math.min(0.2, t - state.lastT))
    state.lastT = t
    const nowMs = performance.now()
    if (!state.conditions || nowMs >= state.checkAt) {
      state.conditions = currentConditions(nowMs)
      state.checkAt = nowMs + CHECK_MS
    }
    const conditions = state.conditions
    const { exercises, layers } = useMilitary.getState()
    const distance = camera.position.length()
    const zoom = zoomScale(distance)
    const far = distance > LOD_DISTANCE
    // 동작 줄이기면 사라지기·옮기기도 바로
    const fade = reducedMotion ? 1 : Math.min(1, delta / FADE_S)
    const ease = reducedMotion ? 1 : 1 - Math.exp(-delta / SHIFT_S)

    for (const id of EXERCISE_IDS) {
      const target = conditions[id].shift
        ? latLonToVector3(conditions[id].shift)
        : BASE_CENTER[id]
      const c = state.center[id]
      for (let i = 0; i < 3; i++) c[i] += (target[i] - c[i]) * ease
      normalize(c)
      rotationBetween(BASE_CENTER[id], c, exerciseLive.shift[id])
    }

    // ── 편대 ──
    const { poses, history, trail } = scratch
    let a = 0
    let segment = 0
    let puff = 0
    const smokeLength = far
      ? Math.ceil(assets.smokePoints / 2)
      : assets.smokePoints
    roster.flights.forEach((r, g) => {
      const { flight, group, aircraft } = r
      const on = exercises[flight.exercise] && layers.flights
      const hold = flightHold(flight, conditions[flight.exercise])
      const goal = on && !hold ? 1 : 0
      const v = state.visible[g]
      state.visible[g] =
        v < goal ? Math.min(goal, v + fade) : Math.max(goal, v - fade)
      const vis = state.visible[g]
      const shift = exerciseLive.shift[flight.exercise]
      const n = Math.min(aircraft.length, groupPoses(group, t, poses))
      for (let k = 0; k < n; k++) {
        rotatePose(poses[k], shift)
        const size =
          AIRCRAFT[aircraft[k]].lengthM * DISPLAY.modelPerMeter.air * zoom * vis
        placeSlot(assets.airSlots[a + k], poses[k], size, far)
      }
      if (flight.smoke && vis > 0) {
        // 결정적인 움직임이라 지난 자리를 다시 계산해 연막을 그림
        for (let s = 0; s < smokeLength; s++) {
          groupPoses(group, t - s * SMOKE.step, history)
          for (let k = 0; k < n; k++) {
            const p = history[k]
            rotatePose(p, shift)
            const back =
              AIRCRAFT[aircraft[k]].lengthM *
              DISPLAY.modelPerMeter.air *
              zoom *
              0.5
            for (let i = 0; i < 3; i++)
              trail[k][s][i] = p.position[i] - p.forward[i] * back
          }
        }
        for (let k = 0; k < n; k++) {
          for (let s = 0; s < smokeLength; s++) {
            const alpha = 0.7 * vis * (1 - s / smokeLength)
            if (s < smokeLength - 1) {
              const p = segment * 6
              const c = segment * 8
              for (let i = 0; i < 3; i++) {
                assets.linePositions[p + i] = trail[k][s][i]
                assets.linePositions[p + 3 + i] = trail[k][s + 1][i]
                assets.lineColors[c + i] = SMOKE_COLOR[i]
                assets.lineColors[c + 4 + i] = SMOKE_COLOR[i]
              }
              assets.lineColors[c + 3] = alpha
              assets.lineColors[c + 7] = 0.7 * vis * (1 - (s + 1) / smokeLength)
              segment++
            }
            if (!far && s > 0) {
              const p = puff * 3
              const c = puff * 4
              for (let i = 0; i < 3; i++) {
                assets.puffPositions[p + i] = trail[k][s][i]
                assets.puffColors[c + i] = SMOKE_COLOR[i]
              }
              assets.puffColors[c + 3] = alpha * 0.35
              puff++
            }
          }
        }
      }
      a += aircraft.length
    })

    // ── 함대·헬기 ──
    let s = 0
    let h = 0
    const phases: HeloState['phase'][] = []
    const k = kmToRadians(DISPLAY.formationSpread / 1000)
    roster.fleets.forEach((r, g) => {
      const { fleet, group } = r
      const on = exercises[fleet.exercise] && layers.fleets
      const shift = exerciseLive.shift[fleet.exercise]
      const n = groupPoses(group, t, poses)
      let carrier: Pose | null = null
      let carrierSize = 0
      for (let j = 0; j < n; j++) {
        rotatePose(poses[j], shift)
        const ship = fleet.ships[j].ship
        const size = SHIPS[ship].lengthM * DISPLAY.modelPerMeter.sea * zoom
        placeSlot(assets.seaSlots[s + j], poses[j], on ? size : 0, far)
        if (ship === 'carrier') {
          carrier = poses[j]
          carrierSize = size
        }
      }
      s += fleet.ships.length
      const helos = state.helos[g]
      const hold = conditions[fleet.exercise].helo !== null || !on
      for (const helo of helos) {
        stepHelo(helo, dt, hold)
        phases.push(helo.phase)
        const slot = assets.heloSlots[h]
        const pose = scratch.pose
        if (!carrier || !on) {
          placeSlot(slot, pose, 0, far)
          if (assets.rotor) place(assets.rotor, h, pose, 0)
          h++
          continue
        }
        const o = heloOffset(helo, scratch.offset)
        const up = carrier.up
        const forward = carrier.forward
        const right = cross(forward, up, scratch.right)
        // 갑판 뒤쪽 헬기 자리 (모형 길이 1 기준 뒤로 0.28)
        const deck = scratch.deck
        for (let i = 0; i < 3; i++)
          deck[i] = up[i] - forward[i] * carrierSize * 0.28
        normalize(deck)
        for (let i = 0; i < 3; i++)
          pose.up[i] =
            deck[i] + (right[i] * o.offset[0] + forward[i] * o.offset[1]) * k
        normalize(pose.up)
        const radius = SEA_RADIUS + carrierSize * 0.03 + HELO_HEIGHT * o.height
        for (let i = 0; i < 3; i++) {
          pose.position[i] = pose.up[i] * radius
          pose.forward[i] = right[i] * o.heading[0] + forward[i] * o.heading[1]
        }
        const d = dot(pose.forward, pose.up)
        for (let i = 0; i < 3; i++) pose.forward[i] -= pose.up[i] * d
        normalize(pose.forward)
        const length = AIRCRAFT.helicopter.lengthM
        const size =
          length *
          zoom *
          (DISPLAY.modelPerMeter.sea +
            (DISPLAY.modelPerMeter.air * HELO_FLY_SCALE -
              DISPLAY.modelPerMeter.sea) *
              o.height)
        placeSlot(slot, pose, size, far)
        if (assets.rotor)
          place(
            assets.rotor,
            h,
            pose,
            far ? 0 : size,
            o.spinning ? t * ROTOR_RATE : 0.4,
          )
        h++
      }
    })
    exerciseLive.helos = phases

    for (const mesh of assets.nearMeshes) mesh.visible = !far
    for (const mesh of assets.farMeshes) mesh.visible = far
    for (const mesh of assets.meshes) mesh.instanceMatrix.needsUpdate = true
    const line = assets.smoke.geometry
    line.setDrawRange(0, segment * 2)
    line.getAttribute('position').needsUpdate = true
    line.getAttribute('color').needsUpdate = true
    const dots = assets.puffs.geometry
    dots.setDrawRange(0, puff)
    dots.getAttribute('position').needsUpdate = true
    dots.getAttribute('color').needsUpdate = true
  })

  return (
    <group name="exercise">
      {assets.meshes.map((mesh) => (
        <primitive key={mesh.name} object={mesh} />
      ))}
      <primitive object={assets.smoke} />
      <primitive object={assets.puffs} />
    </group>
  )
}
