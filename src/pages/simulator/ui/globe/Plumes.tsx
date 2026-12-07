// 지구 위로 솟는 입체 효과입니다: 화산 분출 기둥, 소행성 충돌(불덩이·충격파·버섯구름), 지진파 고리.
// 셰이더로 그리는 지표 효과(화산재 구름 등)와 달리, 여기 것은 따로 만든 3D 도형입니다.

import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { CylinderGeometry, Quaternion, RingGeometry, Vector3 } from 'three'
import { IMPACT_PLUME_SECONDS } from '../../model/planet'
import type { PlumeInput } from '../../model/planet'

/** 위쪽(y축). 도형은 y축을 위로 만들어지므로, 이것을 지표의 바깥 방향으로 돌려 세웁니다 */
const UP = new Vector3(0, 1, 0)

// 성능 규칙(AGENTS.md): 크기가 매 프레임 바뀌는 도형은 크기를 도형 인자(args)로 넘기지 않습니다.
// args가 바뀌면 React Three Fiber가 도형을 버리고 새로 만드는데, 그것을 프레임마다 하면 메모리 할당과 GPU 올리기가 쉴 새 없이 일어납니다.
// - 구는 반지름 1로 한 번 만들고 scale로 키웁니다.
// - 두께가 일정한 고리와 위가 넓어지는 기둥은 scale로 안 되므로, 같은 도형의 "정점 위치만" 고쳐 씁니다(모양은 args로 만든 것과 같음).
/**
 * 정점을 고친 뒤 할 일: GPU에 다시 올리라고 표시하고(needsUpdate), 화면 밖 판정에 쓰는 경계 구를 다시 계산합니다.
 * 경계 구를 안 고치면 도형이 커졌는데도 "화면 밖"으로 잘못 판정되어 사라질 수 있습니다
 */
function commitPositions(geometry: RingGeometry | CylinderGeometry) {
  geometry.attributes.position.needsUpdate = true
  geometry.computeBoundingSphere()
}

/** 한 번만 만든 도형을 컴포넌트가 사라질 때 해제하는 훅(직접 만든 three.js 객체는 직접 치워야 GPU 메모리가 돌아옴) */
function useDisposeOnUnmount(geometry: RingGeometry | CylinderGeometry) {
  useEffect(() => () => geometry.dispose(), [geometry])
}

/** 안쪽·바깥 반지름이 바뀌는 평면 고리. three.js의 RingGeometry와 같은 정점 배치입니다 */
function Ring({
  inner,
  outer,
  segments,
}: {
  inner: number
  outer: number
  segments: number
}) {
  // 도형은 처음 한 번만 만듭니다. useState에 함수를 넘기면 첫 그리기에서만 실행됩니다(useMemo와 달리 React가 값을 버리지 않는다고 보장)
  const [geometry] = useState(() => new RingGeometry(1, 2, segments, 1))
  useDisposeOnUnmount(geometry)
  // 반지름이 바뀌면 정점 위치만 다시 씁니다. 정점은 안쪽 원 한 바퀴, 바깥 원 한 바퀴 순서로 들어 있습니다.
  // useLayoutEffect: 화면에 그려지기 "전에" 고쳐야 한 프레임이라도 옛 모양이 보이지 않습니다
  useLayoutEffect(() => {
    const position = geometry.attributes.position
    for (let j = 0; j <= 1; j++) {
      const radius = j === 0 ? inner : outer
      for (let i = 0; i <= segments; i++) {
        const angle = (i / segments) * Math.PI * 2
        position.setXYZ(
          j * (segments + 1) + i,
          radius * Math.cos(angle),
          radius * Math.sin(angle),
          0,
        )
      }
    }
    commitPositions(geometry)
  }, [geometry, inner, outer, segments])
  // <primitive>: 이미 만든 three.js 객체를 JSX 자리에 끼워 넣는 R3F의 태그. attach="geometry"로 부모 mesh의 도형이 됩니다
  return <primitive object={geometry} attach="geometry" />
}

/** 위·아래 반지름과 높이가 바뀌는 속 빈 기둥. three.js의 CylinderGeometry와 같은 정점 배치입니다 */
function Tube({
  top,
  bottom,
  height,
  segments,
}: {
  top: number
  bottom: number
  height: number
  segments: number
}) {
  const [geometry] = useState(
    () => new CylinderGeometry(1, 1, 1, segments, 1, true),
  )
  useDisposeOnUnmount(geometry)
  useLayoutEffect(() => {
    const position = geometry.attributes.position
    for (let y = 0; y <= 1; y++) {
      const radius = y === 0 ? top : bottom
      for (let x = 0; x <= segments; x++) {
        const theta = (x / segments) * Math.PI * 2
        position.setXYZ(
          y * (segments + 1) + x,
          radius * Math.sin(theta),
          height / 2 - y * height,
          radius * Math.cos(theta),
        )
      }
    }
    commitPositions(geometry)
  }, [geometry, top, bottom, height, segments])
  return <primitive object={geometry} attach="geometry" />
}

/** 분출 효과들의 묶음. 효과마다 key를 주어 React가 같은 효과를 같은 컴포넌트로 이어 가게 합니다 */
export function Plumes({ plumes }: { plumes: PlumeInput[] }) {
  return (
    <group>
      {plumes.map((plume) => (
        <Plume key={plume.id} plume={plume} />
      ))}
    </group>
  )
}

/** 효과 하나. 종류(kind)에 따라 지진파·충돌·화산 기둥으로 나뉩니다 */
function Plume({ plume }: { plume: PlumeInput }) {
  // 지표 위의 자리와 "지표에 수직으로 세우는 회전"을 구합니다. 중심이 바뀔 때만 다시 계산합니다.
  // setFromUnitVectors(UP, normal): y축을 지표의 바깥 방향으로 보내는 회전(쿼터니언)
  const { position, quaternion } = useMemo(() => {
    const normal = new Vector3(...plume.center).normalize()
    return {
      position: normal.clone().multiplyScalar(1.004),
      quaternion: new Quaternion().setFromUnitVectors(UP, normal),
    }
  }, [plume.center])
  if (plume.kind === 'quake') {
    return (
      <QuakeRings plume={plume} position={position} quaternion={quaternion} />
    )
  }
  if (plume.kind === 'impact') {
    return (
      <ImpactBurst plume={plume} position={position} quaternion={quaternion} />
    )
  }
  // 화산 기둥: 4초 동안 자라고(grow), 8초 뒤부터 12초에 걸쳐 옅어집니다(fade)
  const grow = Math.min(1, plume.age / 4)
  const fade = Math.max(0, 1 - Math.max(0, plume.age - 8) / 12)
  if (fade <= 0) return null
  const height = 0.02 + plume.size * 0.12 * grow
  const cap = plume.size * 0.06 * grow + 0.008
  return (
    <group position={position} quaternion={quaternion}>
      {/* 기둥 줄기: 위로 갈수록 넓어지는 관 */}
      <mesh position={[0, height / 2, 0]}>
        <Tube
          top={plume.size * 0.035 * grow + 0.004}
          bottom={0.006}
          height={height}
          segments={16}
        />
        <meshBasicMaterial
          color="#5b5550"
          transparent
          opacity={0.7 * fade}
          depthWrite={false}
        />
      </mesh>
      {/* 기둥 꼭대기의 납작한 구름 */}
      <mesh position={[0, height, 0]} scale={[cap, cap * 0.45, cap]}>
        <sphereGeometry args={[1, 20, 12]} />
        <meshBasicMaterial
          color="#6d655f"
          transparent
          opacity={0.65 * fade}
          depthWrite={false}
        />
      </mesh>
      {/* 분화구의 붉은 고리(깜빡임). toneMapped={false}: 밝기 보정을 꺼서 색이 그대로 빛나게 합니다 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
        <Ring
          inner={0.008}
          outer={0.008 + 0.01 * (1 + Math.sin(plume.age * 6) * 0.3)}
          segments={24}
        />
        <meshBasicMaterial
          color="#ff5a1f"
          transparent
          opacity={0.9 * fade}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

/** 소행성 충돌: 섬광, 불덩이, 지표를 따라 퍼지는 충격파 고리, 버섯구름 */
function ImpactBurst({
  plume,
  position,
  quaternion,
}: {
  plume: PlumeInput
  position: Vector3
  quaternion: Quaternion
}) {
  const t = plume.age
  if (t > IMPACT_PLUME_SECONDS) return null
  // 시간에 따라 변하는 값들: 섬광(1.5초에 사라짐), 불덩이의 커짐, 식어 감(색이 흰빛 → 붉은빛), 전체의 옅어짐
  const flash = Math.max(0, 1 - t / 1.5)
  const ball = Math.min(1, t / 1.2)
  const cool = Math.min(1, t / 6)
  const fade = Math.max(0, 1 - Math.max(0, t - 10) / 15)
  const size = 0.02 + plume.size * 0.16
  const ring = Math.min(1, t / 5) * size * 3
  const fireball = size * (0.3 + ball * 0.7)
  const cloud = size * (0.4 + cool * 0.8)
  const fireColor = `rgb(255, ${Math.round(200 - cool * 150)}, ${Math.round(80 - cool * 70)})`
  return (
    <group position={position} quaternion={quaternion}>
      {/* 불덩이: 반구(구의 위쪽 절반)를 키워 가며 그립니다 */}
      <mesh scale={[fireball, fireball * (0.6 + ball * 0.6), fireball]}>
        <sphereGeometry args={[1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshBasicMaterial
          color={fireColor}
          transparent
          opacity={(0.85 - cool * 0.45) * fade}
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>
      {/* 버섯구름: 불덩이 위로 떠오르는 납작한 구 */}
      <mesh
        position={[0, size * (0.6 + cool * 1.4), 0]}
        scale={[cloud, cloud * 0.5, cloud]}
      >
        <sphereGeometry args={[1, 20, 12]} />
        <meshBasicMaterial
          color="#5f5249"
          transparent
          opacity={0.7 * cool * fade}
          depthWrite={false}
        />
      </mesh>
      {/* 충격파 고리. side={2}는 양면을 모두 그린다는 뜻(three.js의 DoubleSide) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <Ring
          inner={Math.max(0.001, ring * 0.92)}
          outer={ring + 0.002}
          segments={48}
        />
        <meshBasicMaterial
          color="#ffd8a8"
          transparent
          opacity={Math.max(0, 1 - t / 5) * 0.9}
          toneMapped={false}
          side={2}
        />
      </mesh>
      {/* 섬광: 처음 1.5초 동안만 있는 밝은 구 */}
      {flash > 0 ? (
        <mesh>
          <sphereGeometry args={[size * 2.5, 16, 12]} />
          <meshBasicMaterial
            color="#fff6e0"
            transparent
            opacity={flash * 0.8}
            toneMapped={false}
            depthWrite={false}
          />
        </mesh>
      ) : null}
    </group>
  )
}

/** 지진: 멀리 퍼지는 지진파 고리 세 개와, 강한 흔들림 범위를 나타내는 주황색 원 */
function QuakeRings({
  plume,
  position,
  quaternion,
}: {
  plume: PlumeInput
  position: Vector3
  quaternion: Quaternion
}) {
  // strong: 강한 흔들림 반경(라디안). waveReach: 지진파 고리가 퍼지는 거리. area: 범위 표시의 옅어짐(12초)
  const strong = Math.max(0.006, plume.size)
  const waveReach = 0.3 // 약 1,900km
  const area = Math.max(0, 1 - plume.age / 12)
  return (
    <group position={position} quaternion={quaternion}>
      {/* 고리 세 개를 0.8초 간격으로 출발시킵니다. 아직 출발 전이거나 다 퍼졌으면 그리지 않습니다(null) */}
      {[0, 1, 2].map((k) => {
        const t = (plume.age - k * 0.8) / 3.5
        if (t < 0 || t > 1) return null
        const r = waveReach * t
        return (
          <mesh
            key={k}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.002, 0]}
          >
            <Ring
              inner={Math.max(0.0005, r - 0.004)}
              outer={r + 0.002}
              segments={96}
            />
            <meshBasicMaterial
              color="#ffd166"
              transparent
              opacity={(1 - t) * 0.85}
              toneMapped={false}
              side={2}
              depthWrite={false}
            />
          </mesh>
        )
      })}
      {/* 강한 흔들림 범위: 옅은 원과 그 테두리 */}
      {area > 0 ? (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0015, 0]}>
            <circleGeometry args={[strong, 64]} />
            <meshBasicMaterial
              color="#ff8a3d"
              transparent
              opacity={0.28 * area}
              toneMapped={false}
              depthWrite={false}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0016, 0]}>
            <ringGeometry args={[strong * 0.97, strong, 64]} />
            <meshBasicMaterial
              color="#ff8a3d"
              transparent
              opacity={0.9 * area}
              toneMapped={false}
              side={2}
              depthWrite={false}
            />
          </mesh>
        </>
      ) : null}
    </group>
  )
}
