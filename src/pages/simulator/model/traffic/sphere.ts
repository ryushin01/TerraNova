// 구(지구) 위의 길을 다루는 기하 계산입니다: 길 위의 한 점, 진행 방향, 가장 가까운 거리, 장애물을 비켜 가는 점.
// 비행기·배가 지도 위 직선이 아니라 대권(구 위의 가장 짧은 길)을 따라 움직이게 하려면 평면이 아닌 구면 기하가 필요합니다.
//
// 용어: 단위 벡터 = 길이가 1인 방향. 지구 중심에서 지표의 한 점을 가리키는 화살표로 생각하면 됩니다.
// 중심각 = 두 지점을 지구 중심에서 본 각. 반지름을 곱하면 지표 위의 거리가 됩니다.
//
// 성능: 매 프레임 수십 번 불리는 함수는 결과를 담을 배열(out)을 인자로 받아 거기에 씁니다.
// 매번 새 배열을 만들면 쓰레기 수집(GC)이 잦아져 화면이 끊길 수 있기 때문입니다.

import { kmToRadians, latLonToVector3, vector3ToLatLon } from '@/shared/lib'
import type { LatLon, Vec3 } from '@/shared/lib'

/** 지구 반지름(km). kmToRadians(1)이 "1km의 중심각"이므로 그 역수가 반지름입니다(shared의 값과 어긋나지 않게 계산으로 구함) */
const RADIUS_KM = 1 / kmToRadians(1)

/** 구 위의 꺾은선 경로. 꼭짓점 사이는 대권을 따릅니다 */
export interface Path {
  /** 꼭짓점 (단위 벡터). 고리 경로는 처음 점을 끝에 한 번 더 둠 */
  points: Vec3[]
  /** 각 꼭짓점까지 누적 중심각 (라디안) */
  cumulative: number[]
  /** 전체 중심각 (라디안) */
  length: number
}

/** 내적: 두 단위 벡터가 얼마나 같은 쪽을 보는지(같으면 1, 직각이면 0, 반대면 −1). 사이 각의 코사인과 같습니다 */
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/**
 * 외적: 두 벡터에 모두 수직인 벡터. 결과를 out에 씁니다.
 * x, y, z를 먼저 지역 변수에 구해 두는 까닭: out이 a나 b와 같은 배열이어도 계산 도중 값이 덮어써지지 않게 하려는 것
 */
function cross(a: Vec3, b: Vec3, out: Vec3): Vec3 {
  const x = a[1] * b[2] - a[2] * b[1]
  const y = a[2] * b[0] - a[0] * b[2]
  const z = a[0] * b[1] - a[1] * b[0]
  out[0] = x
  out[1] = y
  out[2] = z
  return out
}

/** 벡터의 길이를 1로 맞춥니다(정규화). 길이가 0에 가까우면 방향을 정할 수 없으므로 false를 돌려주고 손대지 않습니다 */
function normalize(v: Vec3): boolean {
  const l = Math.hypot(v[0], v[1], v[2])
  if (l < 1e-12) return false
  v[0] /= l
  v[1] /= l
  v[2] /= l
  return true
}

/**
 * 두 단위 벡터 사이의 중심각(라디안).
 * acos(내적) 대신 atan2(외적의 길이, 내적)을 쓰는 까닭: 각이 아주 작을 때 acos는 오차가 커지는데 이 식은 정확합니다
 */
function angle(a: Vec3, b: Vec3): number {
  const cx = a[1] * b[2] - a[2] * b[1]
  const cy = a[2] * b[0] - a[0] * b[2]
  const cz = a[0] * b[1] - a[1] * b[0]
  return Math.atan2(Math.hypot(cx, cy, cz), dot(a, b))
}

/** 구면 선형 보간: 대권 a→b 위에서 비율 t(0~1) 지점. 두 점이 사실상 같으면 a를 그대로 돌려줍니다 */
function slerp(a: Vec3, b: Vec3, t: number, out: Vec3): Vec3 {
  const omega = angle(a, b)
  if (omega < 1e-9) {
    out[0] = a[0]
    out[1] = a[1]
    out[2] = a[2]
    return out
  }
  const sin = Math.sin(omega)
  const wa = Math.sin((1 - t) * omega) / sin
  const wb = Math.sin(t * omega) / sin
  out[0] = a[0] * wa + b[0] * wb
  out[1] = a[1] * wa + b[1] * wb
  out[2] = a[2] * wa + b[2] * wb
  return out
}

/**
 * 위도·경도 꼭짓점들로 경로를 만듭니다. loop가 참이면 처음 점을 끝에 한 번 더 넣어 고리로 만듭니다.
 * cumulative에 "여기까지의 길이"를 미리 더해 두면, 나중에 "전체의 37% 지점"을 빨리 찾을 수 있습니다
 */
export function makePath(waypoints: readonly LatLon[], loop = false): Path {
  const points = waypoints.map((p) => latLonToVector3(p))
  if (loop && points.length > 1) points.push([...points[0]] as Vec3)
  const cumulative = [0]
  for (let i = 1; i < points.length; i++)
    cumulative.push(cumulative[i - 1] + angle(points[i - 1], points[i]))
  return { points, cumulative, length: cumulative[cumulative.length - 1] }
}

/** 길이 기준 비율 s(0~1)가 몇 번째 구간에 있는지(i)와, 그 구간 안에서의 비율(t) */
function locate(path: Path, s: number): { i: number; t: number } {
  const last = path.points.length - 2
  const target = Math.min(1, Math.max(0, s)) * path.length
  let i = 0
  while (i < last && path.cumulative[i + 1] < target) i++
  const span = path.cumulative[i + 1] - path.cumulative[i]
  return { i, t: span > 0 ? (target - path.cumulative[i]) / span : 0 }
}

/** 경로 위 비율 s 지점의 단위 벡터. `out: Vec3 = [0, 0, 0]`은 넘기지 않으면 새 배열을 쓰라는 기본값입니다 */
export function pointAt(path: Path, s: number, out: Vec3 = [0, 0, 0]): Vec3 {
  // 꼭짓점이 하나뿐이거나 없으면 그 점(없으면 북극)을 돌려줌
  if (path.points.length < 2) {
    const p = path.points[0] ?? [0, 1, 0]
    out[0] = p[0]
    out[1] = p[1]
    out[2] = p[2]
    return out
  }
  const { i, t } = locate(path, s)
  return slerp(path.points[i], path.points[i + 1], t, out)
}

// headingAt이 계산 도중 쓰는 임시 배열. 함수 밖에 한 번만 만들어 두고 다시 씁니다(매번 만들지 않으려고)
const scratchPoint: Vec3 = [0, 0, 0]
const scratchNormal: Vec3 = [0, 0, 0]

/** 경로 위 비율 s 지점에서의 진행 방향(지표에 접하는 단위 벡터). 비행기 모형의 머리가 향할 쪽입니다 */
export function headingAt(path: Path, s: number, out: Vec3 = [0, 0, 0]): Vec3 {
  const p = pointAt(path, s, scratchPoint)
  if (path.points.length >= 2) {
    const { i } = locate(path, s)
    // 대권 a→b를 담은 평면의 법선 n을 구하고(a × b), n × p를 하면 그 점에서 b 쪽으로 가는 방향이 나옵니다
    cross(path.points[i], path.points[i + 1], scratchNormal)
    if (normalize(scratchNormal) && normalize(cross(scratchNormal, p, out)))
      return out
  }
  // 구간 길이가 0이라 방향을 정할 수 없으면 아무 접선이나 씁니다(북쪽, 극점 근처면 x축과 수직인 쪽)
  cross(p, Math.abs(p[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0], out)
  normalize(out)
  return out
}

/**
 * 경로에서 위도(절댓값)가 가장 높은 지점. 태양 폭풍 때 "극지방을 지나는 항로인지" 판단하는 데 씁니다.
 * 대권은 가운데가 극 쪽으로 볼록하게 휘므로 양 끝점만 봐서는 안 됩니다.
 * 구간마다 양 끝과, 그 대권에서 극에 가장 가까운 점(꼭짓점)이 구간 안에 있으면 그 점까지 봅니다
 */
export function peakPoint(path: Path): LatLon {
  let best: Vec3 = path.points[0] ?? [0, 1, 0]
  // 더 높은 위도면 기록을 바꾸는 안쪽 함수. p[1]은 y(북극 방향 성분)로, 위도의 사인과 같습니다
  const consider = (p: Vec3) => {
    if (Math.abs(p[1]) > Math.abs(best[1])) best = p
  }
  const n: Vec3 = [0, 0, 0]
  for (let i = 0; i < path.points.length - 1; i++) {
    const a = path.points[i]
    const b = path.points[i + 1]
    consider(b)
    cross(a, b, n)
    if (!normalize(n)) continue
    // 대권 평면에서 북극에 가장 가까운 방향: 북극 (0,1,0)을 그 평면에 내린 그림자
    const vertex: Vec3 = [-n[0] * n[1], 1 - n[1] * n[1], -n[2] * n[1]]
    if (!normalize(vertex)) continue
    const span = path.cumulative[i + 1] - path.cumulative[i]
    // 그 점과 정반대 점(남쪽 꼭짓점) 둘 다, 구간 안에 있는지 확인: a→v→b의 각을 더한 값이 구간 길이와 같으면 구간 안입니다
    for (const v of [vertex, [-vertex[0], -vertex[1], -vertex[2]] as Vec3])
      if (Math.abs(angle(a, v) + angle(v, b) - span) < 1e-9) consider(v)
  }
  return vector3ToLatLon(best)
}

/** 경로의 최고 위도(도, 절댓값) */
export function peakLatitude(path: Path): number {
  return Math.abs(peakPoint(path).lat)
}

/**
 * 점 p에서 경로까지 가장 가까운 거리(km)와, 그 지점이 경로의 어디쯤인지(비율 s).
 * 화산재 구름이 항로에 걸리는지 등을 판단하는 데 씁니다
 */
export function nearestOnPath(
  path: Path,
  p: LatLon,
): { km: number; s: number } {
  const v = latLonToVector3(p)
  if (path.points.length < 2 || path.length === 0)
    return { km: angle(v, path.points[0] ?? v) * RADIUS_KM, s: 0 }
  let best = { angle: Infinity, s: 0 }
  const consider = (a: number, s: number) => {
    if (a < best.angle) best = { angle: a, s }
  }
  const n: Vec3 = [0, 0, 0]
  const q: Vec3 = [0, 0, 0]
  for (let i = 0; i < path.points.length - 1; i++) {
    const a = path.points[i]
    const b = path.points[i + 1]
    const start = path.cumulative[i]
    const span = path.cumulative[i + 1] - start
    consider(angle(v, a), start / path.length)
    consider(angle(v, b), (start + span) / path.length)
    // 구간의 양 끝 말고, p에서 대권 평면에 수직으로 내린 발(q)이 구간 안에 있으면 그 점이 더 가까울 수 있습니다
    cross(a, b, n)
    if (!normalize(n)) continue
    // v에서 법선 방향 성분을 빼면 평면 위의 그림자가 됩니다
    const d = dot(v, n)
    q[0] = v[0] - n[0] * d
    q[1] = v[1] - n[1] * d
    q[2] = v[2] - n[2] * d
    if (!normalize(q)) continue
    const fromA = angle(a, q)
    if (Math.abs(fromA + angle(q, b) - span) < 1e-9)
      consider(angle(v, q), (start + fromA) / path.length)
  }
  return { km: best.angle * RADIUS_KM, s: best.s }
}

/**
 * a→b 대권이 원(중심 center, 반지름 radiusKm)을 비켜 가도록 "거쳐 갈 점" 하나를 구합니다(우회 항로).
 * 경로에서 원의 중심에 가장 가까운 쪽으로 원 밖에 점을 두고, 그래도 a→점→b가 원을 스치면 조금씩 더 멀리 둡니다(최대 12번)
 */
export function detourAround(
  a: LatLon,
  b: LatLon,
  center: LatLon,
  radiusKm: number,
): LatLon {
  const base = makePath([a, b])
  const c = latLonToVector3(center)
  const q = pointAt(base, nearestOnPath(base, center).s)
  // 원의 중심에서 경로 쪽을 가리키는 방향(중심에 접하는 평면 위). 경로가 정확히 중심을 지나면 정할 수 없어 경로의 법선 쪽을 씁니다
  const d = dot(q, c)
  const dir: Vec3 = [q[0] - c[0] * d, q[1] - c[1] * d, q[2] - c[2] * d]
  if (!normalize(dir)) {
    cross(base.points[0], base.points[1], dir)
    if (!normalize(dir)) dir[1] = 1
  }
  const radius = kmToRadians(radiusKm)
  // 반지름의 1.25배 지점부터 시작해, 안 되면 1.2배씩 밀어냄
  let offset = radius * 1.25
  let via = center
  for (let k = 0; k < 12; k++) {
    const cos = Math.cos(offset)
    const sin = Math.sin(offset)
    via = vector3ToLatLon([
      c[0] * cos + dir[0] * sin,
      c[1] * cos + dir[1] * sin,
      c[2] * cos + dir[2] * sin,
    ])
    // 새 경로가 원에서 반지름의 2% 넘게 떨어졌으면 통과
    if (nearestOnPath(makePath([a, via, b]), center).km > radiusKm * 1.02)
      return via
    offset *= 1.2
  }
  return via
}
