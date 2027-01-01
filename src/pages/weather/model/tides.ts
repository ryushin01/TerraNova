// 물때: 검조소(또는 세계 조석 모형)의 조석 상수에서 만조와 간조를 셈합니다.
// 파일은 scripts/weather/tides.py가 만듭니다. 날씨(기압·바람)로 오르내리는 것은 들어 있지 않습니다.

import { type } from 'arktype'
import { distanceKm } from '@/shared/lib'
import type { LatLon } from '@/shared/lib'

const DEG = Math.PI / 180
const HOUR = 3_600_000

/**
 * 분조마다 [하루에 도는 수, 달 s, 해 h, 달 근지점 p의 배수, 더하는 각, 달 교점 보정의 종류, 보정을 몇 번 곱할지].
 * 계수는 슈레만(Schureman 1958)의 표
 */
const WAVES: Record<
  string,
  readonly [number, number, number, number, number, Node, number]
> = {
  M2: [2, -2, 2, 0, 0, 'm2', 1],
  S2: [2, 0, 0, 0, 0, 'none', 1],
  N2: [2, -3, 2, 1, 0, 'm2', 1],
  K2: [2, 0, 2, 0, 0, 'k2', 1],
  K1: [1, 0, 1, 0, 90, 'k1', 1],
  O1: [1, -2, 1, 0, -90, 'o1', 1],
  P1: [1, 0, -1, 0, -90, 'none', 1],
  Q1: [1, -3, 1, 1, -90, 'o1', 1],
  NU2: [2, -3, 4, -1, 0, 'm2', 1],
  '2N2': [2, -4, 2, 2, 0, 'm2', 1],
  M4: [4, -4, 4, 0, 0, 'm2', 2],
  MS4: [4, -2, 2, 0, 0, 'm2', 1],
}
type Node = 'none' | 'm2' | 'k2' | 'k1' | 'o1'

/** 18.6년마다 도는 달 교점(N)이 진폭(f)과 각(u)에 주는 몫 */
function nodal(kind: Node, n: number): [number, number] {
  const [c1, c2] = [Math.cos(n), Math.cos(2 * n)]
  const [s1, s2, s3] = [Math.sin(n), Math.sin(2 * n), Math.sin(3 * n)]
  switch (kind) {
    case 'none':
      return [1, 0]
    case 'm2':
      return [1 - 0.037 * c1, -2.1 * s1]
    case 'k2':
      return [1.024 + 0.286 * c1 + 0.008 * c2, -17.7 * s1 + 0.7 * s2]
    case 'k1':
      return [1.006 + 0.115 * c1 - 0.009 * c2, -8.9 * s1 + 0.7 * s2]
    case 'o1':
      return [1.009 + 0.187 * c1 - 0.015 * c2, 10.8 * s1 - 1.3 * s2 + 0.2 * s3]
  }
}

/** 분조마다 [진폭(mm), 지각(도)]을 이어 적은 것 */
export type Constants = readonly number[]

/** 그 시각의 물 높이(m, 평균 해수면에서) */
export function tideAt(
  names: readonly string[],
  constants: Constants,
  time: number,
): number {
  const days = (time - Date.UTC(2000, 0, 1, 12)) / (24 * HOUR)
  const century = days / 36_525
  const s = 218.3164477 + 481_267.88123421 * century
  const h = 280.4664567 + 36_000.76982779 * century
  const p = 83.3532465 + 4069.0137287 * century
  const n = (125.0445479 - 1934.1362891 * century) * DEG
  // 그리니치의 하루에서 지난 각
  const t = ((time % (24 * HOUR)) / HOUR) * 15
  return (
    names.reduce((sum, name, i) => {
      const wave = WAVES[name]
      const [turns, ks, kh, kp, add, kind, power] = wave
      const [f, u] = nodal(kind, n)
      const angle = turns * t + ks * s + kh * h + kp * p + add + power * u
      return (
        sum +
        f ** power *
          constants[i * 2] *
          Math.cos((angle - constants[i * 2 + 1]) * DEG)
      )
    }, 0) / 1000
  )
}

export interface Turn {
  time: number
  height: number
  high: boolean
}

/** 만조와 간조. 6분마다 보고 꼭대기는 포물선으로 좁힘 */
export function tideTurns(
  height: (time: number) => number,
  from: number,
  hours: number,
): Turn[] {
  const step = 360_000
  const turns: Turn[] = []
  let [a, b] = [height(from - step), height(from)]
  for (let time = from; time < from + hours * HOUR; time += step) {
    const c = height(time + step)
    if ((b - a) * (c - b) <= 0 && b !== a) {
      const shift = (0.5 * (a - c)) / (a - 2 * b + c || 1)
      turns.push({
        time: time + shift * step,
        height: b - 0.25 * (a - c) * shift,
        high: b > a,
      })
    }
    ;[a, b] = [b, c]
  }
  return turns
}

const fileSchema = type({
  names: 'string[]',
  gauges: type(['string', 'number', 'number', 'number[]']).array(),
})
export type TideFile = typeof fileSchema.infer
export function parseTides(value: unknown): TideFile | null {
  const data = fileSchema(value)
  if (data instanceof type.errors) return null
  // 모르는 분조가 섞이면 틀린 물때가 되므로 통째로 쓰지 않음
  return data.names.every((name) => Object.hasOwn(WAVES, name)) ? data : null
}

export interface TideSource {
  names: readonly string[]
  constants: Constants
  /** 검조소 이름. 없으면 세계 모형 */
  gauge?: string
  away: number
}

/** 가까운 것: 검조소 25km → 모형 60km → 검조소 60km */
export function tideSourceAt(
  gauges: TideFile | null | undefined,
  model: TideFile | null | undefined,
  place: LatLon,
): TideSource | undefined {
  const nearest = (file: TideFile | null | undefined, most: number) => {
    let best: { row: TideFile['gauges'][number]; away: number } | undefined
    for (const row of file?.gauges ?? []) {
      if (Math.abs(row[1] - place.lat) > 0.6) continue
      const away = distanceKm(place, { lat: row[1], lon: row[2] })
      if (away < (best?.away ?? most)) best = { row, away }
    }
    return best
  }
  const gauge = nearest(gauges, 60)
  const grid = nearest(model, 60)
  if (gauges && gauge && (gauge.away < 25 || !grid))
    return {
      names: gauges.names,
      constants: gauge.row[3],
      gauge: gauge.row[0],
      away: gauge.away,
    }
  if (model && grid)
    return { names: model.names, constants: grid.row[3], away: grid.away }
  return undefined
}
