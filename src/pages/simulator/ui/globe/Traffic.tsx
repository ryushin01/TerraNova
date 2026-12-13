// 비행기·배·전투기·우주왕복선을 지구 위에 그리는 층입니다. "어디에 있는가"는 모델(model/traffic/motion.ts)이 계산하고, 이 파일은 그 자세를 받아 그립니다.
//
// 이 층에서 React가 하는 일은 처음에 three.js 객체들을 한 번 만들어 장면에 붙이는 것뿐입니다.
// 그 뒤로는 매 프레임 useFrame 안에서 객체의 행렬과 버퍼를 직접 고칩니다. 탈것 수십 대가 매 프레임 움직여도 React는 다시 그리지 않습니다.
// 그리기 명령을 줄이는 방법:
// - 같은 종류의 모형은 인스턴스 메시 하나로(여객기 30대도 그리기 명령 한 번)
// - 꼬리는 종류와 상관없이 선분 묶음 둘(하늘·바다)로
// - 밤의 불빛은 점 묶음 하나로

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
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
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  Vector3,
} from 'three'
import type { Material, Object3D } from 'three'
import type { Vec3 } from '@/shared/lib'
import {
  createTraffic,
  fighterPose,
  fighterTrail,
  newPose,
  planePose,
  planeTrail,
  shipPose,
  shipTrail,
  shuttlePose,
  shuttleTrail,
  stepTraffic,
} from '../../model/traffic/motion'
import type { Pose, Traffic as TrafficState } from '../../model/traffic/motion'
import { airframeOf } from '../../model/traffic/routes'
import type { Airframe, ShipKind } from '../../model/traffic/routes'
import { useWorld } from '../../model/world/store'
import { swapCustomModels } from './customModels'
import { buildFlame, buildModel } from './trafficModels'
import type { ModelKind } from './trafficModels'

/** 모형의 길이(지구 반지름 1 기준). 카메라가 기본 거리(3.7)일 때의 값이며, 실제보다 훨씬 크게 그려 눈에 보이게 했습니다 */
const SIZE: Record<ModelKind, number> = {
  airliner: 0.022,
  // 대형기는 실제 길이 비율(약 1.2~1.4배)만큼 크게
  superjumbo: 0.027,
  freighter: 0.026,
  heavylift: 0.03,
  fighter: 0.014,
  carrier: 0.028,
  cruise: 0.024,
  container: 0.026,
  orbiter: 0.02,
  stack: 0.034,
}

/** 꼬리를 이루는 점의 수(종류별)와 꼬리 색(비행운, 전투기, 로켓 분사, 배의 물결). 색은 [빨강, 초록, 파랑] 0~1 */
const TRAIL = { plane: 8, ship: 5, fighter: 6, shuttle: 10 }
const CONTRAIL: Vec3 = [0.86, 0.94, 1]
const JET: Vec3 = [0.62, 0.85, 1]
const EXHAUST: Vec3 = [1, 0.62, 0.3]
const WAKE: Vec3 = [0.62, 0.85, 1]

/** 인스턴스 메시로 그리는 종류(우주왕복선은 한 대뿐이라 보통 메시로 그림) */
const INSTANCED = [
  'airliner',
  'superjumbo',
  'freighter',
  'heavylift',
  'fighter',
  'carrier',
  'cruise',
  'container',
] as const

/** 카메라 거리 → 크기 배율. 멀리서는 키우고 가까이서는 줄여, 어느 거리에서도 알아볼 만한 크기로 보이게 합니다(0.45~1.6배) */
function zoomScale(distance: number): number {
  return Math.min(1.6, Math.max(0.45, (distance - 1) / 2.7))
}

/**
 * 꼬리 선 묶음: 머리 쪽은 진하고 끝으로 갈수록 투명해지는 선분들.
 * 모든 탈것의 꼬리를 큰 배열 하나에 이어 담아 한 번에 그립니다. 매 프레임 begin() → add()… → end() 순서로 다시 채웁니다.
 * 클래스로 만든 까닭: 배열과 "지금 몇 개 채웠는지"를 함께 묶어 다루기 좋습니다. readonly·private는 밖에서 바꾸거나 건드리지 못하게 하는 표시입니다
 */
class Trails {
  readonly line: LineSegments
  private readonly positions: Float32Array
  private readonly colors: Float32Array
  private segments = 0

  // 가장 많을 때의 선분 수만큼 배열을 미리 잡아 둡니다(선분 하나 = 점 2개. 위치는 점마다 숫자 3개, 색은 투명도까지 4개).
  // DynamicDrawUsage: "이 자료는 자주 바뀐다"고 GPU에 알려 주는 표시
  constructor(name: string, maxSegments: number, renderOrder: number) {
    this.positions = new Float32Array(maxSegments * 6)
    this.colors = new Float32Array(maxSegments * 8)
    const geometry = new BufferGeometry()
    geometry.setAttribute(
      'position',
      new BufferAttribute(this.positions, 3).setUsage(DynamicDrawUsage),
    )
    geometry.setAttribute(
      'color',
      new BufferAttribute(this.colors, 4).setUsage(DynamicDrawUsage),
    )
    // 처음에는 아무것도 그리지 않음(그릴 범위 0)
    geometry.setDrawRange(0, 0)
    this.line = new LineSegments(
      geometry,
      new LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.line.name = name
    // 이 묶음은 지구 전체에 흩어져 있어 "화면 밖 판정"이 맞지 않으므로 끕니다. renderOrder는 그리는 순서(구름과의 앞뒤 관계를 맞춤)
    this.line.frustumCulled = false
    this.line.renderOrder = renderOrder
  }

  /** 이번 프레임 채우기 시작 */
  begin() {
    this.segments = 0
  }

  /** 꼬리 하나를 더합니다. 점들을 차례로 이어 선분으로 만들고, 뒤로 갈수록 투명도(alpha)를 0에 가깝게 줍니다 */
  add(points: Vec3[], count: number, color: Vec3, alpha: number) {
    const max = this.positions.length / 6
    for (let k = 0; k < count - 1 && this.segments < max; k++) {
      const p = this.segments * 6
      const c = this.segments * 8
      for (let i = 0; i < 3; i++) {
        this.positions[p + i] = points[k][i]
        this.positions[p + 3 + i] = points[k + 1][i]
        this.colors[c + i] = color[i]
        this.colors[c + 4 + i] = color[i]
      }
      this.colors[c + 3] = alpha * (1 - k / (count - 1))
      this.colors[c + 7] = alpha * (1 - (k + 1) / (count - 1))
      this.segments++
    }
  }

  /** 채우기 끝: 채운 만큼만 그리게 하고, 바뀐 자료를 GPU에 다시 올리라고 표시 */
  end() {
    const { geometry } = this.line
    geometry.setDrawRange(0, this.segments * 2)
    geometry.getAttribute('position').needsUpdate = true
    geometry.getAttribute('color').needsUpdate = true
  }

  dispose() {
    this.line.geometry.dispose()
    ;(this.line.material as LineBasicMaterial).dispose()
  }
}

/** 밤 쪽에 있는 탈것의 불빛 점 묶음. 항공기 불빛은 충돌 방지등처럼 깜빡입니다. 쓰는 법은 Trails와 같습니다(begin → add → end) */
class NightLights {
  readonly points: Points
  private readonly positions: Float32Array
  private readonly colors: Float32Array
  private count = 0
  private readonly sun = new Vector3()
  private hasSun = false

  constructor(max: number) {
    this.positions = new Float32Array(max * 3)
    this.colors = new Float32Array(max * 4)
    const geometry = new BufferGeometry()
    geometry.setAttribute(
      'position',
      new BufferAttribute(this.positions, 3).setUsage(DynamicDrawUsage),
    )
    geometry.setAttribute(
      'color',
      new BufferAttribute(this.colors, 4).setUsage(DynamicDrawUsage),
    )
    geometry.setDrawRange(0, 0)
    this.points = new Points(
      geometry,
      new PointsMaterial({
        // size: 3.5와 sizeAttenuation: false → 멀든 가깝든 화면에서 3.5픽셀 크기. AdditiveBlending은 빛을 더하는 방식이라 어두운 밤 쪽에서 밝게 보입니다
        size: 3.5,
        sizeAttenuation: false,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    )
    this.points.name = 'night-lights'
    this.points.frustumCulled = false
    this.points.renderOrder = 3
  }

  /** 이번 프레임의 태양 방향을 정합니다. 태양을 찾지 못했으면 불빛을 켜지 않습니다 */
  begin(sun: Object3D | undefined) {
    this.count = 0
    this.hasSun = !!sun
    if (sun) this.sun.copy(sun.position).normalize()
  }

  /** 탈것 하나의 불빛을 더합니다(밤 쪽에 있을 때만) */
  add(pose: Pose, color: Vec3, alpha: number) {
    if (!this.hasSun || pose.scale <= 0) return
    if (this.count * 3 >= this.positions.length) return
    const [x, y, z] = pose.position
    const r = Math.hypot(x, y, z) || 1
    // 위치 방향과 태양 방향의 내적: 양수면 낮 쪽, 음수면 밤 쪽
    const day = (x * this.sun.x + y * this.sun.y + z * this.sun.z) / r
    // 해가 지평선 가까이 지면서(0.05 → −0.15) 서서히 켜집니다(낮밤 경계에서 갑자기 켜지지 않게)
    const night = Math.min(1, Math.max(0, (0.05 - day) / 0.2))
    if (night <= 0) return
    const p = this.count * 3
    const c = this.count * 4
    this.positions[p] = x
    this.positions[p + 1] = y
    this.positions[p + 2] = z
    this.colors[c] = color[0]
    this.colors[c + 1] = color[1]
    this.colors[c + 2] = color[2]
    this.colors[c + 3] = alpha * night * pose.scale
    this.count++
  }

  end() {
    const { geometry } = this.points
    geometry.setDrawRange(0, this.count)
    geometry.getAttribute('position').needsUpdate = true
    geometry.getAttribute('color').needsUpdate = true
  }

  dispose() {
    this.points.geometry.dispose()
    ;(this.points.material as PointsMaterial).dispose()
  }
}

/** 불빛 색: 항공기(따뜻한 흰색), 전투기(붉은색), 배(노란색) */
const AIR_LIGHT: Vec3 = [1, 0.95, 0.85]
const JET_LIGHT: Vec3 = [1, 0.45, 0.4]
const SHIP_LIGHT: Vec3 = [1, 0.85, 0.55]
/** 충돌 방지등의 깜빡임: 1.2초마다 0.12초 동안 밝게(1), 나머지는 은은하게(0.45) */
const strobe = (time: number) => (time % 1.2 < 0.12 ? 1 : 0.45)

/** [0, 0, 0] 점 n개를 만듭니다(꼬리 계산용 임시 배열) */
const points = (n: number): Vec3[] =>
  Array.from({ length: n }, () => [0, 0, 0] as Vec3)

/** 그리는 데 필요한 three.js 객체를 모두 만듭니다(재질, 인스턴스 메시, 우주왕복선 메시, 꼬리, 불빛). 돌려주는 dispose()로 한꺼번에 치웁니다 */
function createAssets(traffic: TrafficState) {
  // 모든 모형이 함께 쓰는 재질 하나. vertexColors: 모형의 정점에 칠해 둔 색을 씁니다
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.6,
    metalness: 0.15,
    // 밤 쪽에서도 윤곽이 보이도록 아주 옅게 스스로 빛나게 합니다
    emissive: new Color('#0d2236'),
    emissiveIntensity: 0.6,
    side: DoubleSide,
  })
  // 탈것마다 "자기 종류의 인스턴스 메시에서 몇 번째 칸인지"를 정합니다. counts[kind]++는 지금 값을 쓰고 1을 올립니다
  const shipCounts: Record<ShipKind, number> = {
    carrier: 0,
    cruise: 0,
    container: 0,
  }
  const shipSlots = traffic.ships.map((ship) => ({
    kind: ship.lane.kind,
    index: shipCounts[ship.lane.kind]++,
  }))
  const planeCounts: Record<Airframe, number> = {
    airliner: 0,
    superjumbo: 0,
    freighter: 0,
    heavylift: 0,
  }
  const planeSlots = traffic.planes.map((plane) => {
    const kind = airframeOf(plane.route)
    return { kind, index: planeCounts[kind]++ }
  })
  const counts = {
    ...planeCounts,
    fighter: traffic.fighters.length,
    ...shipCounts,
  }
  // 모든 칸을 처음에는 크기 0(안 보임)으로 채워 둡니다
  const hidden = new Matrix4().makeScale(0, 0, 0)
  // 종류 → 인스턴스 메시. `{} as Record<…>`: 빈 객체로 시작해 아래 반복문에서 채우므로 타입을 미리 알려 줍니다
  const meshes = {} as Record<
    (typeof INSTANCED)[number],
    InstancedMesh<BufferGeometry, MeshStandardMaterial>
  >
  for (const kind of INSTANCED) {
    const mesh = new InstancedMesh(buildModel(kind), material, counts[kind])
    mesh.name = kind
    // models/ 폴더에 같은 이름의 glTF가 있으면 이 종류의 도형을 바꿔 끼웁니다(customModels.ts)
    mesh.userData.modelKey = kind
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, hidden)
    meshes[kind] = mesh
  }

  // 한 대뿐인 것(우주왕복선)을 위한 보통 메시. matrixAutoUpdate를 꺼서 행렬을 우리가 직접 씁니다
  const single = (
    name: string,
    geometry: BufferGeometry,
    mat: Material = material,
  ) => {
    const mesh = new Mesh(geometry, mat)
    mesh.name = name
    mesh.matrixAutoUpdate = false
    mesh.frustumCulled = false
    mesh.visible = false
    return mesh
  }
  const flameMaterial = new MeshBasicMaterial({
    color: '#ffb347',
    transparent: true,
    opacity: 0.9,
    blending: AdditiveBlending,
    depthWrite: false,
  })
  const stack = single('shuttle-stack', buildModel('stack'))
  stack.userData.modelKey = 'stack'
  const orbiter = single('shuttle-orbiter', buildModel('orbiter'))
  orbiter.userData.modelKey = 'orbiter'
  const flame = single('shuttle-flame', buildFlame(), flameMaterial)

  // 하늘의 꼬리는 구름 "뒤에"(renderOrder 2), 배의 물결은 구름 "앞에"(−1) 그려서 구름이 물결을 덮게 합니다
  const air = new Trails(
    'air-trails',
    traffic.planes.length * (TRAIL.plane - 1) +
      traffic.fighters.length * (TRAIL.fighter - 1) +
      (TRAIL.shuttle - 1),
    2,
  )
  const sea = new Trails(
    'sea-trails',
    traffic.ships.length * (TRAIL.ship - 1),
    -1,
  )
  const lights = new NightLights(
    traffic.planes.length + traffic.ships.length + traffic.fighters.length + 1,
  )

  return {
    meshes,
    planeSlots,
    shipSlots,
    stack,
    orbiter,
    flame,
    air,
    sea,
    lights,
    dispose() {
      for (const mesh of Object.values(meshes)) {
        mesh.geometry.dispose()
        mesh.dispose()
      }
      stack.geometry.dispose()
      orbiter.geometry.dispose()
      flame.geometry.dispose()
      material.dispose()
      flameMaterial.dispose()
      air.dispose()
      sea.dispose()
      lights.dispose()
    },
  }
}

// compose가 쓰는 임시 행렬·벡터(매 프레임 새로 만들지 않음)
const matrix = new Matrix4()
const xAxis = new Vector3()
const yAxis = new Vector3()
const zAxis = new Vector3()
const sized = new Vector3()

/**
 * 자세(위치·위쪽·진행 방향) → 변환 행렬. 모형은 앞쪽이 +Z, 위쪽이 +Y로 만들어져 있어, 세 축을 자세에 맞춘 뒤 크기를 곱하고 위치를 넣습니다.
 * 크기가 0이면 크기 0 행렬(안 보임)
 */
function compose(out: Matrix4, pose: Pose, size: number): Matrix4 {
  const s = size * pose.scale
  if (s <= 0) return out.makeScale(0, 0, 0)
  yAxis.fromArray(pose.up)
  zAxis.fromArray(pose.forward)
  // 오른쪽(x) = 위(y) × 앞(z). 세 축이 서로 수직이어야 모형이 찌그러지지 않습니다
  xAxis.crossVectors(yAxis, zAxis)
  out.makeBasis(xAxis, yAxis, zAxis).scale(sized.set(s, s, s))
  return out.setPosition(pose.position[0], pose.position[1], pose.position[2])
}

// 분사 불꽃의 길이를 바꿀 때 쓰는 임시 행렬
const flicker = new Matrix4()

/** Traffic이 받는 값 */
interface TrafficProps {
  /** 동작 줄이기: 움직이지 않고 재해에 따른 결항·우회만 바로 반영 */
  reducedMotion: boolean
}

/**
 * 운항 층: 여객기(초대형 포함)·화물기·초대형 수송기·전투기·우주왕복선과 항공모함·크루즈선·컨테이너선.
 * 실제 항로를 본뜬 가상 운항이고, 화산재·태양 폭풍·쓰나미·지진·소행성·침수·태풍에 따라 우회·결항·피항합니다
 */
export function Traffic({ reducedMotion }: TrafficProps) {
  // 운항 상태와 three.js 객체는 처음 한 번만 만듭니다. 사라질 때 객체를 치웁니다
  const traffic = useMemo(() => createTraffic(), [])
  const assets = useMemo(() => createAssets(traffic), [traffic])
  useEffect(() => () => assets.dispose(), [assets])
  // models/ 폴더의 glTF로 모형을 바꿔 끼웁니다(없거나 망가지면 코드 모형 그대로). 층이 사라지면 취소
  useEffect(
    () =>
      swapCustomModels([
        ...Object.values(assets.meshes),
        assets.stack,
        assets.orbiter,
      ]),
    [assets],
  )
  // 계산용 임시 자세와 꼬리 점 배열
  const scratch = useMemo(
    () => ({
      pose: newPose(),
      plane: points(TRAIL.plane),
      ship: points(TRAIL.ship),
      fighter: points(TRAIL.fighter),
      shuttle: points(TRAIL.shuttle),
    }),
    [],
  )

  // 태양 방향 그룹(Planet 안)은 한 번 찾아 두고, 지구가 다시 만들어지면 다시 찾습니다
  const sunRef = useRef<Object3D | undefined>(undefined)

  // 매 프레임: 운항을 한 걸음 진행하고, 탈것마다 자세를 구해 행렬·꼬리·불빛을 채웁니다
  useFrame(({ camera, clock, scene }, delta) => {
    // 동작 줄이기면 움직이지 않음(dt 0). 그래도 재해에 따른 결항·우회는 반영됩니다
    const dt = reducedMotion ? 0 : Math.min(delta, 0.1)
    // 세계 상태는 구독하지 않고 getState()로 직접 읽습니다(구독하면 상태가 바뀔 때마다 이 컴포넌트가 다시 그려짐)
    stepTraffic(traffic, useWorld.getState(), performance.now(), dt)
    const zoom = zoomScale(camera.position.length())
    const { meshes, planeSlots, shipSlots, air, sea, lights } = assets
    const { pose } = scratch
    if (!sunRef.current?.parent)
      sunRef.current = scene.getObjectByName('sun-light')
    const blink = reducedMotion ? 0.8 : strobe(clock.elapsedTime)
    air.begin()
    sea.begin()
    lights.begin(sunRef.current)

    for (let i = 0; i < traffic.planes.length; i++) {
      const plane = traffic.planes[i]
      const slot = planeSlots[i]
      planePose(plane, pose)
      // 그 종류의 인스턴스 메시에서 자기 칸에 행렬을 씀
      meshes[slot.kind].setMatrixAt(
        slot.index,
        compose(matrix, pose, SIZE[slot.kind] * zoom),
      )
      const n = planeTrail(plane, scratch.plane)
      air.add(scratch.plane, n, CONTRAIL, 0.55 * pose.scale)
      lights.add(pose, AIR_LIGHT, blink)
    }
    for (let i = 0; i < traffic.ships.length; i++) {
      const ship = traffic.ships[i]
      const slot = shipSlots[i]
      shipPose(ship, pose)
      meshes[slot.kind].setMatrixAt(
        slot.index,
        compose(matrix, pose, SIZE[slot.kind] * zoom),
      )
      sea.add(scratch.ship, shipTrail(ship, scratch.ship), WAKE, 0.4)
      lights.add(pose, SHIP_LIGHT, 0.8)
    }
    for (let i = 0; i < traffic.fighters.length; i++) {
      fighterPose(traffic, i, pose)
      meshes.fighter.setMatrixAt(i, compose(matrix, pose, SIZE.fighter * zoom))
      air.add(
        scratch.fighter,
        fighterTrail(traffic, i, scratch.fighter),
        JET,
        0.5,
      )
      lights.add(pose, JET_LIGHT, blink)
    }
    // 인스턴스 행렬이 바뀌었으니 GPU에 다시 올리라고 표시
    for (const mesh of Object.values(meshes))
      mesh.instanceMatrix.needsUpdate = true

    // 우주왕복선: 발사 모습(탱크·부스터 포함)과 궤도선 가운데 하나만 보이게 합니다
    const { stacked, flame } = shuttlePose(traffic.shuttle, pose)
    const { stack, orbiter, flame: fire } = assets
    stack.visible = stacked
    orbiter.visible = !stacked
    const body = stacked ? stack : orbiter
    compose(body.matrix, pose, SIZE[stacked ? 'stack' : 'orbiter'] * zoom)
    body.matrixWorldNeedsUpdate = true
    lights.add(pose, AIR_LIGHT, 0.9)
    fire.visible = flame > 0
    if (fire.visible) {
      // 분사 불꽃의 길이를 조금씩 흔들어 일렁이게 합니다(동작 줄이기면 고정)
      const length = flame * (reducedMotion ? 1 : 0.85 + 0.3 * Math.random())
      fire.matrix.copy(stack.matrix).multiply(flicker.makeScale(1, 1, length))
      fire.matrixWorldNeedsUpdate = true
    }
    air.add(
      scratch.shuttle,
      shuttleTrail(traffic.shuttle, scratch.shuttle),
      EXHAUST,
      0.6,
    )

    air.end()
    sea.end()
    lights.end()
  })

  return (
    <group>
      {/* 직접 만든 three.js 객체들을 <primitive>로 장면에 붙입니다 */}
      {Object.values(assets.meshes).map((mesh) => (
        <primitive key={mesh.name} object={mesh} />
      ))}
      <primitive object={assets.stack} />
      <primitive object={assets.orbiter} />
      <primitive object={assets.flame} />
      <primitive object={assets.air.line} />
      <primitive object={assets.sea.line} />
      <primitive object={assets.lights.points} />
    </group>
  )
}
