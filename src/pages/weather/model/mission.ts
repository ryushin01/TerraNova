// 우주 지도(Original Universe)와 오가는 미션의 지구 쪽 셈. 이야기는 지어냈지만 바람·파도·비는 그 자리의 실제 예보입니다.
// 우주 지도가 주소에 담아 보낸 값(mission, run)에서 이어지고, 가장 좋은 점수를 두 사이트가 함께 보는 저장소에 남깁니다.

import { distanceKm } from '@/shared/lib'
import type { LatLon } from '@/shared/lib'
import { endOf, startOf, valueAt } from './data'
import type { Meta, PointForecast } from './data'
import { sampleAt } from './forecast'
import { sunAltitude } from './sky'

const HOUR = 3_600_000
/** 귀환선이 대기에 닿을 수 있는 동안(시간) */
const WINDOW = 12
const STEP = 3

/** 돌아오는 길마다 견디는 바람(m/s)·파도(m)와 닿는 위도. 우주 지도의 안내 글과 같은 값 */
export const WAYS = {
  fast: { wind: 8, wave: 1.5, lat: 30 },
  steady: { wind: 10, wave: 2, lat: 40 },
  slow: { wind: 12, wave: 2.5, lat: 50 },
} as const
type Way = keyof typeof WAYS

export interface Run {
  mission: 'rescue'
  way: Way
  /** 우주에서 지구까지 걸리는 시간 */
  hours: number
  /** 우주 지도에서 얻은 점수(30점까지) */
  points: number
}

/** 주소에 담겨 온 미션. 모르는 값이면 없는 것으로 봄 */
export function runFrom(search: string): Run | undefined {
  const query = new URLSearchParams(search)
  const found = /^[a-z]{1,12}\.(fast|steady|slow)\.(\d{1,3})\.(\d{1,2})$/.exec(
    query.get('run') ?? '',
  )
  if (query.get('mission') !== 'rescue' || !found) return undefined
  const way = found[1] === 'fast' || found[1] === 'slow' ? found[1] : 'steady'
  const hours = Number(found[2])
  const points = Number(found[3])
  if (hours < 6 || hours > 200 || points > 30) return undefined
  return { mission: 'rescue', way, hours, points }
}

/** 내릴 수 있는 시각들(3시간마다). 예보가 끝나는 때를 넘지 않음 */
export function landingTimes(meta: Meta, run: Run, now: number): number[] {
  // 지난 표본이면 예보가 시작한 때를 지금으로 침
  const from = now > endOf(meta) ? startOf(meta) : Math.max(now, startOf(meta))
  const aim =
    startOf(meta) +
    Math.round((from - startOf(meta)) / HOUR / STEP) * STEP * HOUR
  const last = endOf(meta) - WINDOW * HOUR
  const first = Math.min(aim + Math.round(run.hours / STEP) * STEP * HOUR, last)
  return Array.from(
    { length: WINDOW / STEP + 1 },
    (_, i) => first + i * STEP * HOUR,
  )
}

export type Grade = 'good' | 'close' | 'bad'
export interface Check {
  id: 'wind' | 'wave' | 'sky' | 'light' | 'ship'
  /** 원래 단위의 값: m/s, m, mm/h, 해의 높이(도), km */
  value: number
  grade: Grade
  points: number
  of: number
}
export interface Landing {
  /** 내릴 수 없는 까닭. 있으면 점수를 셈하지 않음 */
  barred?: 'land' | 'far'
  checks: readonly Check[]
}

const graded = (value: number, good: number, close: number): Grade =>
  value <= good ? 'good' : value <= close ? 'close' : 'bad'

/** 그 자리와 시각에 내리면 어떨지. away는 구조선이 나오는 가장 가까운 도시까지(km) */
export function judge(
  point: PointForecast,
  place: LatLon,
  time: number,
  run: Run,
  away: number,
): Landing {
  const limit = WAYS[run.way]
  const wave = valueAt(point, 'wave', time)
  // 파도 자료는 0.5도 칸이라 바다 한가운데서도 칸의 가운데가 39km까지 떨어짐. 그보다 멀면 땅
  if (
    !Number.isFinite(wave) ||
    !point.sea ||
    distanceKm(place, point.sea.at) > 40
  )
    return { barred: 'land', checks: [] }
  if (Math.abs(place.lat) > limit.lat) return { barred: 'far', checks: [] }
  const now = sampleAt(point, time)
  const cape = valueAt(point, 'cape', time)
  const sky: Grade =
    now.rain > 4 || (cape > 1000 && now.rain > 1)
      ? 'bad'
      : now.rain > 0.5
        ? 'close'
        : 'good'
  const light = sunAltitude(place, time)
  const check = (
    id: Check['id'],
    value: number,
    grade: Grade,
    of: number,
  ): Check => ({
    id,
    value,
    grade,
    of,
    points: grade === 'good' ? of : grade === 'close' ? of / 2 : 0,
  })
  return {
    checks: [
      check(
        'wind',
        now.wind,
        graded(now.wind, limit.wind, limit.wind * 1.25),
        20,
      ),
      check('wave', wave, graded(wave, limit.wave, limit.wave * 1.25), 20),
      check('sky', now.rain, sky, 10),
      check('light', light, light > 0 ? 'good' : 'bad', 4),
      check('ship', away, graded(away, 300, 900), 16),
    ],
  }
}

export type Ending = 'safe' | 'rough' | 'lost'
/** 끝맺음과 점수. 바람이나 파도를 견디지 못하면 구조에 실패한 것이라 40점을 넘지 못함 */
export function finish({ checks }: Landing, run: Run) {
  const grade = (id: Check['id']) => checks.find((one) => one.id === id)?.grade
  const sum = run.points + checks.reduce((all, one) => all + one.points, 0)
  const ending: Ending =
    grade('wind') === 'bad' || grade('wave') === 'bad'
      ? 'lost'
      : ['wind', 'wave', 'sky'].some(
            (id) => checks.find((one) => one.id === id)?.grade !== 'good',
          )
        ? 'rough'
        : 'safe'
  return { ending, score: ending === 'lost' ? Math.min(40, sum) : sum }
}

const BEST = 'terranova:missions'
/** 더 좋은 점수면 남기고, 지금까지의 가장 좋은 점수를 돌려줌 */
export function keepBest(id: Run['mission'], score: number): number {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(BEST) ?? '{}')
    const all = typeof saved === 'object' && saved !== null ? saved : {}
    const before: unknown = Reflect.get(all, id)
    const best = Math.max(score, typeof before === 'number' ? before : 0)
    window.localStorage.setItem(BEST, JSON.stringify({ ...all, [id]: best }))
    return best
  } catch {
    // 저장이 막혀도 이번 점수는 보임
    return score
  }
}
