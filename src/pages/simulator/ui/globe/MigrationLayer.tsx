// 인구 이동을 지구 위에 그립니다: 떠나는 도시에서 가까운 안전한 도시로 가는 호(곡선)와, 그 위를 움직이는 점.
// 호와 점을 하나씩 물체로 만들지 않고, 모든 호를 선분 묶음 하나로, 모든 점을 점 묶음 하나로 그립니다(그리기 명령 두 번).

import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { BufferAttribute, BufferGeometry, Color } from 'three'
import { getSite } from '../../model/site/data'
import { flowArc } from '../../model/migration/arcs'
import type { MigrationFlow } from '../../model/migration/flows'
import { useMigrationFlows } from '../useMigrationFlows'

/** 호 하나를 나누는 구간 수(많을수록 매끈하지만 정점이 늘어남) */
export const ARC_SEGMENTS = 24
/** 점이 호를 한 번 지나는 데 걸리는 화면 시간(초) */
const TRIP_SECONDS = 12
/** 흐름 종류별 색: 해수면 이주(하늘색), 재해 피난(주황) */
const COLORS = {
  sea: new Color('#5ad1e6'),
  disaster: new Color('#ff9f43'),
} as const

/** 흐름 하나에 움직이는 점의 수(1~6개). 옮겨 가는 사람이 많을수록 많습니다. log2라서 두 배가 될 때마다 한 개씩 늡니다 */
export function particleCount(millions: number): number {
  return Math.min(6, 1 + Math.floor(Math.log2(1 + millions)))
}

/** 인구 이동 층. 흐름이 하나도 없으면 아무것도 그리지 않습니다 */
export function MigrationLayer({ reducedMotion }: { reducedMotion: boolean }) {
  const flows = useMigrationFlows()
  return flows.length ? (
    <MigrationArcs flows={flows} reducedMotion={reducedMotion} />
  ) : null
}

/** 호와 점을 그리는 부분(스토리·테스트에서 흐름을 직접 넣어 볼 수 있게 따로 내보냄) */
export function MigrationArcs({
  flows,
  reducedMotion,
}: {
  flows: readonly MigrationFlow[]
  reducedMotion: boolean
}) {
  // 흐름이 바뀔 때만 도형을 다시 만듭니다. 한 번에 네 가지를 만들어 구조 분해로 받습니다
  const { lines, points, paths, particles } = useMemo(() => {
    // 흐름마다 호의 점들을 계산. getSite(…)! 의 느낌표는 "undefined가 아님"을 타입스크립트에 알리는 것(흐름은 있는 도시로만 만들어짐)
    const arcPaths = flows.map((flow) =>
      flowArc(getSite(flow.from)!, getSite(flow.to)!, ARC_SEGMENTS),
    )
    // 선분 묶음용 배열. 구간 하나가 선분 하나(점 2개)이고 점마다 x, y, z 3개라 구간 수 × 6칸.
    // Float32Array는 GPU로 그대로 넘어가는 숫자 배열입니다
    const linePositions = new Float32Array(arcPaths.length * ARC_SEGMENTS * 6)
    const lineColors = new Float32Array(linePositions.length)
    arcPaths.forEach((path, f) => {
      const color = COLORS[flows[f].kind]
      for (let s = 0; s < ARC_SEGMENTS; s++)
        // [시작점, 끝점].entries()는 [순번, 값] 쌍을 줍니다. 배열에서 이 점이 들어갈 자리(at)를 계산해 위치와 색을 씁니다
        for (const [k, p] of [path[s], path[s + 1]].entries()) {
          const at = ((f * ARC_SEGMENTS + s) * 2 + k) * 3
          linePositions.set(p, at)
          lineColors.set([color.r, color.g, color.b], at)
        }
    })
    // BufferGeometry: 정점 자료를 직접 넣는 도형. 'position'과 'color' 속성을 붙입니다(3은 점 하나에 숫자 3개라는 뜻)
    const lineGeometry = new BufferGeometry()
    lineGeometry.setAttribute('position', new BufferAttribute(linePositions, 3))
    lineGeometry.setAttribute('color', new BufferAttribute(lineColors, 3))

    // 움직이는 점들: 흐름마다 n개를 호 위에 고르게 벌려 놓습니다(offset)
    const moving = flows.flatMap((flow, f) => {
      const n = particleCount(flow.millions)
      return Array.from({ length: n }, (_, k) => ({ path: f, offset: k / n }))
    })
    const pointColors = new Float32Array(moving.length * 3)
    moving.forEach((p, i) => {
      const color = COLORS[flows[p.path].kind]
      pointColors.set([color.r, color.g, color.b], i * 3)
    })
    const pointGeometry = new BufferGeometry()
    pointGeometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array(moving.length * 3), 3),
    )
    pointGeometry.setAttribute('color', new BufferAttribute(pointColors, 3))
    return {
      lines: lineGeometry,
      points: pointGeometry,
      paths: arcPaths,
      particles: moving,
    }
  }, [flows])

  // 정리: 도형을 새로 만들거나 컴포넌트가 사라질 때 옛 도형을 해제
  useEffect(
    () => () => {
      lines.dispose()
      points.dispose()
    },
    [lines, points],
  )

  // 점들을 호 위의 자리에 놓습니다. 동작 줄이기면 움직이지 않고 호의 가운데에 멈춰 둡니다
  const place = (seconds: number) => {
    const position = points.getAttribute('position') as BufferAttribute
    particles.forEach((p, i) => {
      // t: 호 위의 진행률(0~1). 시간이 흐르면 늘고, 1을 넘으면 0으로 돌아갑니다(% 1)
      const t = reducedMotion ? 0.5 : (seconds / TRIP_SECONDS + p.offset) % 1
      const path = paths[p.path]
      // t가 몇 번째 구간(j)의 어디쯤(u)인지 찾아 그 구간의 양 끝 사이를 직선으로 섞습니다
      const x = t * ARC_SEGMENTS
      const j = Math.min(ARC_SEGMENTS - 1, Math.floor(x))
      const u = x - j
      const a = path[j]
      const b = path[j + 1]
      position.setXYZ(
        i,
        a[0] + (b[0] - a[0]) * u,
        a[1] + (b[1] - a[1]) * u,
        a[2] + (b[2] - a[2]) * u,
      )
    })
    position.needsUpdate = true
  }
  // 처음 그릴 때와 다시 그릴 때 점을 제자리에(의존성 배열이 없어 그릴 때마다 실행). 화면에 나오기 전에 놓으려고 useLayoutEffect
  useLayoutEffect(() => place(0))
  // 매 프레임 점을 옮김(동작 줄이기면 하지 않음)
  useFrame(({ clock }) => {
    if (!reducedMotion) place(clock.elapsedTime)
  })

  return (
    <group name="migration">
      {/* 호. vertexColors: 정점마다 넣어 둔 색을 씁니다 */}
      <lineSegments geometry={lines}>
        <lineBasicMaterial
          vertexColors
          transparent
          opacity={0.55}
          toneMapped={false}
          depthWrite={false}
        />
      </lineSegments>
      {/* 움직이는 점. sizeAttenuation: 멀리 있는 점은 작게 */}
      <points geometry={points}>
        <pointsMaterial
          vertexColors
          size={0.014}
          sizeAttenuation
          transparent
          toneMapped={false}
          depthWrite={false}
        />
      </points>
    </group>
  )
}
