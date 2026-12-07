// 도시와 도시를 잇는 호(곡선)의 점들을 계산합니다. 인구 이동 흐름을 지구 위에 선으로 그릴 때 씁니다.

import { latLonToVector3 } from '@/shared/lib'
import type { LatLon, Vec3 } from '@/shared/lib'

/** 지구(반지름 1) 표면에서 살짝 뜬 높이. 표면과 같은 높이면 선이 지표에 묻혀 깜빡입니다 */
const SURFACE = 1.004

/**
 * 호의 가운데가 떠오르는 높이. 가까운 도시끼리는 낮게(0.015), 지구 반대편이면 높게(0.075).
 * angle은 두 도시 사이의 중심각(라디안, 0~π)입니다
 */
export function arcLift(angle: number): number {
  return 0.015 + 0.06 * (angle / Math.PI)
}

/** 두 도시를 잇는 대권 호(구 위의 가장 짧은 길)의 점 목록(segments + 1개) */
export function flowArc(from: LatLon, to: LatLon, segments = 24): Vec3[] {
  const a = latLonToVector3(from)
  const b = latLonToVector3(to)
  // 두 방향의 내적 = 사이 각의 코사인. 계산 오차로 범위를 넘지 않게 −1~1로 자릅니다
  const cos = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))
  const angle = Math.acos(cos)
  const sin = Math.sin(angle)
  const lift = arcLift(angle)
  const points: Vec3[] = []
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    // 구면 선형 보간(slerp): 구 위에서 일정한 속도로 a에서 b로 가는 점.
    // 그냥 직선으로 섞으면(lerp) 선이 지구 속을 지나갑니다. 두 점이 같으면(sin이 0) 0으로 나누게 되므로 직선 섞기로 대신합니다
    const wa = sin < 1e-9 ? 1 - t : Math.sin((1 - t) * angle) / sin
    const wb = sin < 1e-9 ? t : Math.sin(t * angle) / sin
    // 높이: 양 끝은 표면, 가운데(t = 0.5)에서 가장 높게. sin(π·t)이 0 → 1 → 0으로 변합니다
    const r = SURFACE + lift * Math.sin(Math.PI * t)
    points.push([
      (wa * a[0] + wb * b[0]) * r,
      (wa * a[1] + wb * b[1]) * r,
      (wa * a[2] + wb * b[2]) * r,
    ])
  }
  return points
}
