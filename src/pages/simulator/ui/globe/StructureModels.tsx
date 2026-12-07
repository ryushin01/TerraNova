// 지어진 구조물을 지구 위에 3D 모형으로 그립니다(방조제, 쓰나미 방벽, 해협 댐 등).
// 공사 중인 구조물은 주황색 반투명, 완공된 구조물은 파란색으로 보여 상태를 색과 투명도 둘로 구별합니다.

import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Quaternion, Vector3 } from 'three'
import type { Group, Object3D } from 'three'
import { latLonToVector3 } from '@/shared/lib'
import type { LatLon } from '@/shared/lib'
import type { BuiltStructure } from '../../model/structure/types'

/** 위쪽(y축). 모형을 지표의 바깥 방향으로 세울 때 기준 */
const UP = new Vector3(0, 1, 0)

/** StructureModels가 받는 값 */
interface StructureModelsProps {
  structures: BuiltStructure[]
  /** 완공되어 가동 중인 구조물 id */
  activeIds: string[]
  /** 지점 id → 좌표 */
  locate: (siteId: string) => LatLon | undefined
}

/**
 * 구조물 하나의 모형. 종류(kind)에 따라 다른 도형을 그립니다.
 * meshStandardMaterial은 조명의 영향을 받는 표준 재질이고, emissive는 스스로 내는 빛(밤 쪽에서도 보이게)입니다.
 * 지표에 놓이지 않는 종류(궤도·전 지구)는 여기서 그리지 않고 null을 돌려줍니다(아래의 따로 만든 컴포넌트가 그림)
 */
function Model({
  structure,
  active,
}: {
  structure: BuiltStructure
  active: boolean
}) {
  // 가동 중이면 파랑, 공사 중이면 주황 반투명
  const color = active ? '#00a1ff' : '#fc6a18'
  const opacity = active ? 1 : 0.55
  switch (structure.kind) {
    case 'sea-wall':
      return (
        <mesh position={[0, 0.006, 0]}>
          <torusGeometry args={[0.03, 0.004, 4, 32]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.6}
            transparent
            opacity={opacity}
          />
        </mesh>
      )
    case 'tsunami-barrier':
      return (
        <mesh position={[0, 0.008, 0]}>
          <cylinderGeometry
            args={[0.04, 0.04, 0.012, 32, 1, true, 0, Math.PI]}
          />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.5}
            transparent
            opacity={opacity * 0.8}
            side={2}
          />
        </mesh>
      )
    case 'strait-dam':
      return (
        <mesh position={[0, 0.008, 0]}>
          <boxGeometry args={[0.16, 0.014, 0.012]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.5}
            transparent
            opacity={opacity}
          />
        </mesh>
      )
    case 'glacier-curtain':
      return (
        <mesh position={[0, 0.01, 0]}>
          <boxGeometry args={[0.12, 0.02, 0.003]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.4}
            transparent
            opacity={opacity * 0.85}
          />
        </mesh>
      )
    case 'magma-relief':
      return (
        <group>
          {[0, 1, 2].map((i) => (
            <mesh
              key={i}
              position={[
                Math.cos((i * 2 * Math.PI) / 3) * 0.022,
                0.02,
                Math.sin((i * 2 * Math.PI) / 3) * 0.022,
              ]}
            >
              <cylinderGeometry args={[0.002, 0.002, 0.04, 6]} />
              <meshStandardMaterial
                color={color}
                emissive={color}
                emissiveIntensity={0.6}
                transparent
                opacity={opacity}
              />
            </mesh>
          ))}
        </group>
      )
    case 'firefighting-base':
      return (
        <group>
          <mesh position={[0, 0.01, 0]}>
            <boxGeometry args={[0.014, 0.02, 0.014]} />
            <meshStandardMaterial
              color={color}
              emissive={color}
              emissiveIntensity={0.5}
              transparent
              opacity={opacity}
            />
          </mesh>
          <mesh position={[0.02, 0.006, 0]}>
            <boxGeometry args={[0.02, 0.004, 0.006]} />
            <meshStandardMaterial
              color="#ff6b6b"
              emissive="#ff6b6b"
              emissiveIntensity={0.4}
              transparent
              opacity={opacity}
            />
          </mesh>
        </group>
      )
    case 'desalination':
      return (
        <group>
          {[-0.012, 0.012].map((x) => (
            <mesh key={x} position={[x, 0.008, 0]}>
              <cylinderGeometry args={[0.008, 0.008, 0.016, 16]} />
              <meshStandardMaterial
                color={color}
                emissive={color}
                emissiveIntensity={0.5}
                transparent
                opacity={opacity}
              />
            </mesh>
          ))}
          <mesh position={[0, 0.002, 0.03]}>
            <boxGeometry args={[0.004, 0.002, 0.05]} />
            <meshStandardMaterial
              color="#9fd8ff"
              transparent
              opacity={opacity}
            />
          </mesh>
        </group>
      )
    case 'seismic-retrofit':
      return (
        <group>
          {[-0.008, 0.008].map((x) => (
            <mesh key={x} position={[x, 0.012, 0]}>
              <boxGeometry args={[0.006, 0.024, 0.006]} />
              <meshStandardMaterial
                color={color}
                emissive={color}
                emissiveIntensity={0.5}
                transparent
                opacity={opacity}
              />
            </mesh>
          ))}
          <mesh position={[0, 0.012, 0]} rotation={[0, 0, Math.PI / 4]}>
            <boxGeometry args={[0.024, 0.003, 0.004]} />
            <meshStandardMaterial
              color={color}
              emissive={color}
              emissiveIntensity={0.5}
              transparent
              opacity={opacity}
            />
          </mesh>
        </group>
      )
    case 'solar-shade':
    case 'planetary-defense':
    case 'carbon-capture':
    case 'renewable-transition':
    case 'space-weather-shield':
      return null
  }
}

/** 행성 방위 요격 위성: 지구 둘레의 기울어진 궤도에 네 기가 고르게 놓여 천천히 돕니다. 궤도는 가는 고리로 그립니다 */
function DefenseSatellites({ active }: { active: boolean }) {
  const ref = useRef<Group>(null)
  // 매 프레임 조금씩 돌림. delta(지난 프레임 뒤 흐른 초)를 곱해 화면 주사율과 상관없이 같은 빠르기로 돕니다
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.25
  })
  const color = active ? '#00a1ff' : '#fc6a18'
  return (
    <group ref={ref} rotation={[0.45, 0, 0.2]}>
      {[0, 1, 2, 3].map((i) => {
        const a = (i * Math.PI) / 2
        return (
          <mesh key={i} position={[Math.cos(a) * 1.35, 0, Math.sin(a) * 1.35]}>
            <octahedronGeometry args={[0.018]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        )
      })}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.35, 0.0015, 4, 128]} />
        <meshBasicMaterial color={color} transparent opacity={0.35} />
      </mesh>
    </group>
  )
}

/** 우주 차양막: 태양과 지구 사이에 떠서 햇빛을 조금 가리는 큰 막. 늘 태양 쪽에 있어야 하므로 매 프레임 태양 방향을 따라갑니다 */
function SolarShade({ active }: { active: boolean }) {
  const ref = useRef<Group>(null)
  // 태양 방향을 나타내는 그룹(Planet 안의 "sun-light")을 이름으로 찾아 기억해 둡니다.
  // 매 프레임 찾으면 느리므로 한 번 찾아 두고, 지구가 다시 만들어져 그 그룹이 장면에서 떨어져 나가면(parent가 없어짐) 다시 찾습니다
  const anchor = useRef<Object3D | undefined>(undefined)
  useFrame(({ scene }) => {
    if (!anchor.current?.parent)
      anchor.current = scene.getObjectByName('sun-light')
    const sun = anchor.current
    if (sun && ref.current) {
      // 태양 방향으로 지구 반지름의 1.9배 지점에 놓고, 지구 중심을 바라보게 합니다
      ref.current.position.copy(sun.position).normalize().multiplyScalar(1.9)
      ref.current.lookAt(0, 0, 0)
    }
  })
  return (
    <group ref={ref}>
      <mesh>
        <circleGeometry args={[0.22, 6]} />
        <meshStandardMaterial
          color={active ? '#9fd8ff' : '#fc6a18'}
          emissive={active ? '#00a1ff' : '#fc6a18'}
          emissiveIntensity={0.3}
          metalness={0.8}
          roughness={0.2}
          transparent
          opacity={active ? 0.55 : 0.35}
          side={2}
        />
      </mesh>
    </group>
  )
}

/** 우주 기상 감시 위성: 태양 쪽에서 태양을 지켜봅니다(차양막보다 가깝고 조금 위). 몸체와 좌우 태양전지판 */
function WeatherSentinel({ active }: { active: boolean }) {
  const ref = useRef<Group>(null)
  const anchor = useRef<Object3D | undefined>(undefined)
  useFrame(({ scene }) => {
    if (!anchor.current?.parent)
      anchor.current = scene.getObjectByName('sun-light')
    const sun = anchor.current
    if (sun && ref.current) {
      ref.current.position.copy(sun.position).normalize().multiplyScalar(1.6)
      ref.current.position.y += 0.22
      ref.current.lookAt(0, 0, 0)
    }
  })
  const color = active ? '#00a1ff' : '#fc6a18'
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.022, 0.022, 0.03]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.5}
        />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.045, 0, 0]}>
          <boxGeometry args={[0.06, 0.002, 0.024]} />
          <meshStandardMaterial
            color="#9fd8ff"
            emissive={color}
            emissiveIntensity={0.25}
            metalness={0.6}
            roughness={0.3}
          />
        </mesh>
      ))}
    </group>
  )
}

/** 구조물 모형들 */
export function StructureModels({
  structures,
  activeIds,
  locate,
}: StructureModelsProps) {
  // 지표에 놓이는 구조물마다 자리와 회전을 계산합니다(구조물 목록이 바뀔 때만).
  // 궤도·전 지구 종류는 지점이 없으므로 여기서 빼고(flatMap에서 빈 배열), 아래에서 따로 그립니다
  const placed = useMemo(
    () =>
      structures.flatMap((structure) => {
        if (
          structure.kind === 'solar-shade' ||
          structure.kind === 'carbon-capture' ||
          structure.kind === 'renewable-transition' ||
          structure.kind === 'planetary-defense' ||
          structure.kind === 'space-weather-shield'
        )
          return []
        const at = locate(structure.siteId)
        if (!at) return []
        const [x, y, z] = latLonToVector3(at, 1.003)
        const quaternion = new Quaternion().setFromUnitVectors(
          UP,
          new Vector3(x, y, z).normalize(),
        )
        return [{ structure, position: [x, y, z] as const, quaternion }]
      }),
    [structures, locate],
  )
  // 지점 없이 그리는 구조물이 있는지 찾음
  const shade = structures.find((s) => s.kind === 'solar-shade')
  const defense = structures.find((s) => s.kind === 'planetary-defense')
  const sentinel = structures.find((s) => s.kind === 'space-weather-shield')

  return (
    <group>
      {/* 지표 위의 구조물들: 자리에 놓고 지표에 수직으로 세운 그룹 안에 모형을 그립니다 */}
      {placed.map(({ structure, position, quaternion }) => (
        <group key={structure.id} position={position} quaternion={quaternion}>
          <Model
            structure={structure}
            active={activeIds.includes(structure.id)}
          />
        </group>
      ))}
      {/* 궤도·우주 구조물 */}
      {shade ? <SolarShade active={activeIds.includes(shade.id)} /> : null}
      {defense ? (
        <DefenseSatellites active={activeIds.includes(defense.id)} />
      ) : null}
      {sentinel ? (
        <WeatherSentinel active={activeIds.includes(sentinel.id)} />
      ) : null}
    </group>
  )
}
