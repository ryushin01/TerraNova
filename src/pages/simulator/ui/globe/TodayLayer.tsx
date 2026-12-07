// '오늘의 지구'의 실제 지진을 지구 표면의 점으로 그립니다.
//
// 인스턴스 메시(InstancedMesh): 같은 도형·재질을 "여러 개" 그릴 때, 물체를 수백 개 만드는 대신 한 번의 그리기 명령으로 그리는 방법입니다.
// 개수만큼의 위치·크기(행렬)와 색만 따로 넘깁니다. 지진이 200건이어도 그리기 명령은 한 번입니다.

import { useLayoutEffect, useRef } from 'react'
import { Color, Object3D, Vector3 } from 'three'
import type { InstancedMesh } from 'three'
import { latLonToVector3 } from '@/shared/lib'
import type { TodayQuake } from '../../model/today/today'

/** 지구(반지름 1) 표면 바로 위. 표면과 같으면 겹쳐서 깜빡입니다 */
const RADIUS = 1.004
/** 점의 색: 자료 시각 기준 최근 24시간(주황)과 그 이전(연한 노랑) */
const RECENT = new Color('#ff6a3d')
const OLDER = new Color('#ffc46b')

/** 규모 → 점의 크기. 규모 4.5에서 지름 0.01(약 32km), 규모가 1 커질 때마다 0.012씩 커집니다 */
export function quakeSize(mag: number): number {
  return 0.005 + Math.max(0, mag - 4.5) * 0.006
}

/**
 * 실제 지진(지난 7일, 규모 4.5 이상)의 점들.
 * 움직이지 않으므로 자료가 바뀔 때만 위치를 씁니다. 매 프레임 할 일이 없어 "필요할 때만 그리기"와 잘 맞습니다
 */
export function TodayLayer({
  quakes,
  now,
}: {
  quakes: readonly TodayQuake[]
  /** 최근 24시간을 가를 기준 시각 (자료를 받은 시각, UTC ms) */
  now: number
}) {
  const ref = useRef<InstancedMesh>(null)
  // 인스턴스마다 위치·방향·크기를 행렬로 써 넣습니다. useLayoutEffect라 화면에 그려지기 전에 끝납니다
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    // dummy: 행렬을 만들려고 잠깐 쓰는 빈 물체. 위치·회전·크기를 정하고 updateMatrix()를 부르면 그 셋을 합친 행렬이 나옵니다
    const dummy = new Object3D()
    const outward = new Vector3()
    quakes.forEach((quake, i) => {
      dummy.position.set(...latLonToVector3(quake, RADIUS))
      // 원 도형은 +z를 보게 만들어져 있어, 지구 바깥쪽을 보도록 돌립니다(자기 위치의 2배 지점을 바라봄)
      dummy.lookAt(outward.copy(dummy.position).multiplyScalar(2))
      dummy.scale.setScalar(quakeSize(quake.mag))
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      mesh.setColorAt(i, now - quake.time < 86_400_000 ? RECENT : OLDER)
    })
    // 그릴 개수를 정하고, 행렬과 색이 바뀌었으니 GPU에 다시 올리라고 표시
    mesh.count = quakes.length
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [quakes, now])
  return (
    <instancedMesh
      ref={ref}
      name="today-quakes"
      // args의 세 번째가 인스턴스 최대 개수. 0이면 오류라 최소 1. 개수가 바뀌면 부모가 key를 바꿔 이 컴포넌트를 새로 만듭니다
      args={[undefined, undefined, Math.max(1, quakes.length)]}
      // frustumCulled={false}: "화면 밖이면 안 그림" 판정을 끕니다. 인스턴스들이 지구 전체에 흩어져 있어 판정이 맞지 않습니다
      frustumCulled={false}
    >
      <circleGeometry args={[1, 24]} />
      <meshBasicMaterial
        transparent
        opacity={0.85}
        toneMapped={false}
        depthWrite={false}
      />
    </instancedMesh>
  )
}
