// 우주 지도(Original Universe)와 오가는 미션의 지구 쪽 셈. 이야기는 지어냈지만 바람·파도·비는 그 자리의 실제 예보입니다.
// 우주 지도가 주소에 담아 보낸 값(mission, run)에서 이어지고, 가장 좋은 점수를 두 사이트가 함께 보는 저장소에 남깁니다.

import { distanceKm, latLonToVector3, vector3ToLatLon } from '@/shared/lib'
import type { LatLon } from '@/shared/lib'
import { endOf, startOf, valueAt } from './data'
import type { Meta, PointForecast } from './data'
import { sampleAt } from './forecast'
import { sunAltitude } from './sky'

const HOUR = 3_600_000
/** 귀환선이 대기에 닿을 수 있는 동안, 폭풍이 머무는 동안(시간) */
const WINDOW = 12
const STEP = 3

/** 돌아오는 길마다 견디는 바람(m/s)·파도(m)와 닿는 위도. 우주 지도의 안내 글과 같은 값 */
export const WAYS = {
  fast: { wind: 8, wave: 1.5, lat: 30 },
  steady: { wind: 10, wave: 2, lat: 40 },
  slow: { wind: 12, wave: 2.5, lat: 50 },
} as const
type Way = keyof typeof WAYS

/** 자기 폭풍의 세기(Kp). 셀수록 오로라가 낮은 위도까지 내려옴 */
type Kp = 7 | 8 | 9

interface Trip {
  /** 우주에서 지구까지 걸리는 시간 */
  hours: number
  /** 우주 지도에서 얻은 점수 */
  points: number
}
export interface Rescue extends Trip {
  mission: 'rescue'
  way: Way
}
export interface Storm extends Trip {
  mission: 'storm'
  kp: Kp
}
/** 발사는 지구에서 시작하므로 우주에서 온 점수가 없음 */
export interface Voyager extends Trip {
  mission: 'voyager'
}
/**
 * 조각이 터지는 곳. 우주 지도의 줄거리와 같은 이름.
 * 그날 바람이 잔잔한 곳이면 먼지가 그 자리에 머물러 맞힐 것이 없으므로, 가까운 후보 가운데 바람이 센 곳을 씀
 */
export const SITES = {
  siberia: [
    { lat: 60.9, lon: 101.9 },
    { lat: 64, lon: 96 },
    { lat: 66.5, lon: 108 },
    { lat: 57.5, lon: 109 },
  ],
  sahara: [
    { lat: 22, lon: 8 },
    { lat: 25.5, lon: 15 },
    { lat: 19, lon: 19 },
    { lat: 26.5, lon: 1 },
  ],
  patagonia: [
    { lat: -46, lon: -69 },
    { lat: -49.5, lon: -70.5 },
    { lat: -43, lon: -68 },
    { lat: -51.5, lon: -71 },
  ],
} as const satisfies Record<string, readonly LatLon[]>
export type Site = keyof typeof SITES
export interface Asteroid extends Trip {
  mission: 'asteroid'
  site: Site
}
export type Run = Rescue | Storm | Voyager | Asteroid

/** 우주 지도에서 얻을 수 있는 가장 큰 점수 */
export const SPACE_POINTS = { rescue: 30, storm: 24, asteroid: 24 } as const

const WAY_OF: Record<string, Way | undefined> = {
  fast: 'fast',
  steady: 'steady',
  slow: 'slow',
}
const SITE_OF: Record<string, Site | undefined> = {
  siberia: 'siberia',
  sahara: 'sahara',
  patagonia: 'patagonia',
}
const KP_OF: Record<string, Kp | undefined> = { k7: 7, k8: 8, k9: 9 }

/** 주소에 담겨 온 미션. 모르는 값이면 없는 것으로 봄 */
export function runFrom(search: string): Run | undefined {
  const query = new URLSearchParams(search)
  const found = /^[a-z]{1,12}\.([a-z\d]{1,12})\.(\d{1,3})\.(\d{1,2})$/.exec(
    query.get('run') ?? '',
  )
  if (!found) return undefined
  const trip = { hours: Number(found[2]), points: Number(found[3]) }
  if (trip.hours < 6 || trip.hours > 200) return undefined
  const mission = query.get('mission')
  const way = WAY_OF[found[1]]
  if (mission === 'rescue' && way && trip.points <= SPACE_POINTS.rescue)
    return { mission, way, ...trip }
  if (mission === 'voyager' && found[1] === 'launch')
    return { mission, ...trip, points: 0 }
  const site = SITE_OF[found[1]]
  if (mission === 'asteroid' && site && trip.points <= SPACE_POINTS.asteroid)
    return { mission, site, ...trip }
  const kp = KP_OF[found[1]]
  if (mission === 'storm' && kp && trip.points <= SPACE_POINTS.storm)
    return { mission, kp, ...trip }
  return undefined
}

/** 내릴 수 있거나 폭풍이 머무는 시각들(3시간마다). 예보가 끝나는 때를 넘지 않음 */
export function missionTimes(meta: Meta, run: Run, now: number): number[] {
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
  run: Rescue,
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
export function finish({ checks }: Landing, run: Rescue) {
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

// ── 태양 폭풍 추적 ──

/** 2025년 지구 자기장 쌍극자의 북쪽 끝(IGRF-14) */
const POLE = { lat: 80.8, lon: -72.7 }
const DEG = Math.PI / 180
/** 자기 위도: 오로라와 정전 위험은 지도의 위도가 아니라 이것을 따름 */
export function magneticLatitude({ lat, lon }: LatLon): number {
  const a = lat * DEG
  const b = POLE.lat * DEG
  return (
    Math.asin(
      Math.sin(a) * Math.sin(b) +
        Math.cos(a) * Math.cos(b) * Math.cos((lon - POLE.lon) * DEG),
    ) / DEG
  )
}
/** 오로라가 머리 위까지 내려오는 자기 위도(NOAA 우주기상예측센터의 Kp 표) */
const OVAL: Record<Kp, number> = { 7: 52.2, 8: 50.1, 9: 48.1 }
export const ovalOf = (kp: Kp) => OVAL[kp]
/** 전력망에 센 전류가 흐를 수 있는 선은 오로라보다 조금 더 낮은 위도로 어림 */
export const riskOf = (kp: Kp) => OVAL[kp] - 3

/** 자기 위도가 같은 곳을 이은 고리. 남북 둘 */
export function magneticRings(latitude: number): LatLon[][] {
  const pole = latLonToVector3(POLE)
  // 자기 극을 축으로 한 두 방향
  const side = unit(cross3(pole, [0, 1, 0]))
  const other = cross3(pole, side)
  return [1, -1].map((half) =>
    Array.from({ length: 121 }, (_, i) => {
      const turn = (i / 120) * 2 * Math.PI
      const up = Math.sin(latitude * DEG) * half
      const out = Math.cos(latitude * DEG)
      return vector3ToLatLon([
        pole[0] * up +
          (side[0] * Math.cos(turn) + other[0] * Math.sin(turn)) * out,
        pole[1] * up +
          (side[1] * Math.cos(turn) + other[1] * Math.sin(turn)) * out,
        pole[2] * up +
          (side[2] * Math.cos(turn) + other[2] * Math.sin(turn)) * out,
      ])
    }),
  )
}
type Three = [number, number, number]
const cross3 = (a: readonly number[], b: readonly number[]): Three => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (a: Three): Three => {
  const size = Math.hypot(...a)
  return [a[0] / size, a[1] / size, a[2] / size]
}

/** 경보를 낼 도시 후보. 위도만 보면 속기 쉬운 곳을 섞음(이르쿠츠크는 시카고보다 북쪽이지만 자기 위도는 낮음) */
export const GRID_CITIES = [
  'Stockholm',
  'Irkutsk',
  'Chicago',
  'Cape Town',
  'Hobart',
  'Harbin',
  'Montréal',
  'Buenos Aires',
] as const
export const WARNINGS = 4

/** 오로라를 볼 자리의 세 가지: 밤, 맑음, 자기 위도 */
export interface Watch {
  id: 'dark' | 'clear' | 'magnetic'
  /** 해의 높이(도), 구름(%), 자기 위도(도) */
  value: number
  grade: Grade
  points: number
  of: number
}
export function watchAt(
  point: PointForecast,
  place: LatLon,
  time: number,
  run: Storm,
): readonly Watch[] {
  const sun = sunAltitude(place, time)
  const cloud = valueAt(point, 'cloud', time)
  const magnetic = Math.abs(magneticLatitude(place))
  const watch = (
    id: Watch['id'],
    value: number,
    grade: Grade,
    of: number,
  ): Watch => ({
    id,
    value,
    grade,
    of,
    points: grade === 'good' ? of : grade === 'close' ? of / 2 : 0,
  })
  return [
    watch('dark', sun, graded(sun, -12, -6), 12),
    watch('clear', cloud, graded(cloud, 30, 65), 16),
    // 머리 위가 아니어도 지평선 쪽으로는 5도쯤 더 낮은 곳에서도 보임
    watch(
      'magnetic',
      magnetic,
      graded(-magnetic, -ovalOf(run.kp), 5 - ovalOf(run.kp)),
      12,
    ),
  ]
}

/** 맞게 낸 경보 하나의 점수 */
export const WARNING_POINTS = 9
export const isAtRisk = (place: LatLon, run: Storm) =>
  Math.abs(magneticLatitude(place)) >= riskOf(run.kp)

export type StormEnding = 'bright' | 'faint' | 'dark'
/** 경보는 맞힌 수만큼, 오로라는 세 가지가 모두 되어야 봄. 하나라도 안 되면 보지 못한 것이라 60점을 넘지 못함 */
export function finishStorm(
  warned: readonly LatLon[],
  watches: readonly Watch[],
  run: Storm,
): { ending: StormEnding; score: number; right: number } {
  const right = warned.filter((place) => isAtRisk(place, run)).length
  const ending = watches.some((one) => one.grade === 'bad')
    ? 'dark'
    : watches.every((one) => one.grade === 'good')
      ? 'bright'
      : 'faint'
  const sum =
    run.points +
    right * WARNING_POINTS +
    watches.reduce((all, one) => all + one.points, 0)
  return { ending, right, score: ending === 'dark' ? Math.min(60, sum) : sum }
}

// ── 보이저의 길 ──

/** 보이저가 떠난 케이프커내버럴 41번 발사대 */
export const PAD = { lat: 28.583, lon: -80.583 }
/** 발사를 고를 수 있는 날 수 */
const DAYS = 5
/** 내일부터 닷새를 세 시간마다 */
export function launchTimes(meta: Meta, now: number): number[] {
  const [first] = missionTimes(
    meta,
    { mission: 'voyager', hours: 24, points: 0 },
    now,
  )
  const last = Math.min(endOf(meta), first + DAYS * 24 * HOUR)
  return Array.from(
    { length: Math.floor((last - first) / HOUR / STEP) + 1 },
    (_, i) => first + i * STEP * HOUR,
  )
}

export interface Launch {
  id: 'window' | 'gust' | 'rain' | 'storm' | 'cloud'
  /** 협정 세계시의 시, m/s, mm/h, J/kg, % */
  value: number
  grade: Grade
  points: number
  of: number
}
/** 발사 규칙: 목성으로 가는 창은 하루에 여섯 시간(현지 아침~낮)뿐이고, 바람·비·번개·구름이 모두 괜찮아야 함 */
export function launchAt(
  point: PointForecast,
  time: number,
): readonly Launch[] {
  const now = sampleAt(point, time)
  const hour = new Date(time).getUTCHours()
  const cape = valueAt(point, 'cape', time)
  const rule = (
    id: Launch['id'],
    value: number,
    grade: Grade,
    of: number,
  ): Launch => ({
    id,
    value,
    grade,
    of,
    points: grade === 'good' ? of : grade === 'close' ? of / 2 : 0,
  })
  return [
    rule('window', hour, hour >= 12 && hour <= 18 ? 'good' : 'bad', 6),
    rule('gust', now.gust, graded(now.gust, 10, 15), 8),
    rule('rain', now.rain, graded(now.rain, 0.05, 0.3), 8),
    rule('storm', cape, graded(cape, 300, 1000), 6),
    rule('cloud', now.cloud, graded(now.cloud, 40, 80), 4),
  ]
}
/** 구름이 많은 것만으로는 미루지 않지만, 나머지 하나라도 안 되면 쏘지 못함 */
export const canLaunch = (rules: readonly Launch[]) =>
  rules.every((rule) => rule.grade !== 'bad' || rule.id === 'cloud')

// ── 소행성 막기 ──

/** 먼지가 떠가는 시간과 한 걸음(시간) */
export const DRIFT = 24
const DRIFT_STEP = 3
/** 먼지가 뜬 높이의 바람은 땅 위 10m보다 셈. 그 비율은 어림 */
const ALOFT = 1.5
const KM_PER_DEGREE = 111.2

/** 그 자리의 바람(m/s)에 실려 hours 동안 간 곳 */
export function blown(
  { lat, lon }: LatLon,
  [u, v]: readonly [number, number],
  hours: number,
): LatLon {
  const km = (hours * 3600 * ALOFT) / 1000
  const north = lat + (v * km) / KM_PER_DEGREE
  const shrink = Math.max(0.1, Math.cos(lat * DEG))
  const east = lon + (u * km) / KM_PER_DEGREE / shrink
  return {
    lat: Math.max(-85, Math.min(85, north)),
    lon: ((((east + 180) % 360) + 360) % 360) - 180,
  }
}

/** 바람을 읽어 가며 세 시간씩 이은 먼지의 길. read는 그 자리·시각의 바람을 돌려줌 */
export async function dustPath(
  from: LatLon,
  start: number,
  read: (at: LatLon, time: number) => Promise<readonly [number, number]>,
): Promise<LatLon[]> {
  const path = [from]
  for (let hour = 0; hour < DRIFT; hour += DRIFT_STEP) {
    const at = path[path.length - 1]
    // 걸음의 가운데 시각의 바람을 씀
    const wind = await read(at, start + (hour + DRIFT_STEP / 2) * HOUR)
    path.push(blown(at, wind, DRIFT_STEP))
  }
  return path
}

/** 터진 뒤 하루 동안 그 자리의 평균 바람(m/s) */
export function windiness(point: PointForecast, start: number): number {
  let sum = 0
  for (let hour = 0; hour <= DRIFT; hour += DRIFT_STEP) {
    const at = start + hour * HOUR
    sum += Math.hypot(valueAt(point, 'u', at), valueAt(point, 'v', at))
  }
  return Number.isFinite(sum) ? sum / (DRIFT / DRIFT_STEP + 1) : 0
}

/** 맞힌 점수의 가장 큰 값 */
export const GUESS_POINTS = 76
/** 이만큼(km) 안이면 다 맞힌 것으로 보고, 이만큼 벗어나면 0점 */
const SPOT_ON = 120
const MISSED = 1100
export type DustEnding = 'close' | 'near' | 'far'
export function finishDust(
  guess: LatLon,
  end: LatLon,
  run: Asteroid,
): { ending: DustEnding; away: number; points: number; score: number } {
  const away = distanceKm(guess, end)
  const share = Math.max(
    0,
    Math.min(1, 1 - (away - SPOT_ON) / (MISSED - SPOT_ON)),
  )
  const points = Math.round(GUESS_POINTS * share)
  return {
    ending: away <= 250 ? 'close' : away <= 650 ? 'near' : 'far',
    away,
    points,
    score: run.points + points,
  }
}
/** 먼지가 터지고 떠가는 동안이 예보 안에 들도록 고른 터지는 시각 */
export function burstTime(meta: Meta, run: Asteroid, now: number): number {
  const [first] = missionTimes(meta, run, now)
  return Math.min(first, endOf(meta) - DRIFT * HOUR)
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
