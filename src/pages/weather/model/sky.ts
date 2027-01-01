// 해와 달: 뜨고 지는 시각, 높이, 달의 모양, 밤하늘에서 위성이 지나가는 시각.

import {
  dateToDecimalYear,
  equatorialToLatLon,
  latLonToVector3,
  moonEquatorial,
} from '@/shared/lib'
import type { LatLon } from '@/shared/lib'
import type { Text } from './text'

const MINUTE = 60_000
const DEG = Math.PI / 180

/** 2000년 1월 1일 12시(UTC)부터 지난 날 */
const daysSince2000 = (time: number) =>
  (time - Date.UTC(2000, 0, 1, 12)) / 86_400_000
/** 그리니치 항성시(도): 별에 대해 지구가 돌아간 각 */
const starTime = (time: number) =>
  280.46062 + 360.98564737 * daysSince2000(time)

/**
 * 해가 바로 위에 있는 땅. 시뮬레이터의 subsolarPoint는 균시차를 빼서 해돋이가 15분까지 어긋나므로,
 * 여기서는 천문 연감의 간단식(오차 1분 안)을 씀
 */
export function sunUnder(time: number): LatLon {
  const d = daysSince2000(time)
  const g = (357.529 + 0.98560028 * d) * DEG
  const lambda =
    (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) *
    DEG
  const tilt = (23.439 - 3.6e-7 * d) * DEG
  return equatorialToLatLon(
    Math.atan2(Math.cos(tilt) * Math.sin(lambda), Math.cos(lambda)) / DEG,
    Math.asin(Math.sin(tilt) * Math.sin(lambda)) / DEG,
    starTime(time),
  )
}

/** 그 자리에서 본 천체의 높이(도). 천체 바로 아래 땅의 위도·경도로 계산 */
function altitude(place: LatLon, under: LatLon) {
  const a = latLonToVector3(place)
  const b = latLonToVector3(under)
  return (
    90 -
    Math.acos(
      Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])),
    ) /
      DEG
  )
}
export const sunAltitude = (place: LatLon, time: number) =>
  altitude(place, sunUnder(time))

const moonUnder = (time: number) => {
  const { ra, dec } = moonEquatorial(dateToDecimalYear(new Date(time)))
  return equatorialToLatLon(ra, dec, starTime(time))
}
/** 달은 가까워 땅 가운데에서 본 것보다 낮게 보임(시차 0.95도까지) */
export const moonAltitude = (place: LatLon, time: number) => {
  const high = altitude(place, moonUnder(time))
  return high - 0.95 * Math.cos(high * DEG)
}

/** 달이 보이는 방위각(북 0도, 시계 방향) */
export function azimuth(place: LatLon, under: LatLon) {
  const lat = place.lat * DEG
  const to = under.lat * DEG
  const turn = (under.lon - place.lon) * DEG
  const east = Math.sin(turn) * Math.cos(to)
  const north =
    Math.cos(lat) * Math.sin(to) - Math.sin(lat) * Math.cos(to) * Math.cos(turn)
  return (((Math.atan2(east, north) / DEG) % 360) + 360) % 360
}
export const moonAzimuth = (place: LatLon, time: number) =>
  azimuth(place, moonUnder(time))

interface Crossing {
  rise?: number
  set?: number
}
/** from부터 하루 안에 높이가 level을 지나는 시각. 10분마다 보고 사이를 좁힘 */
export function crossings(
  height: (time: number) => number,
  from: number,
  level: number,
  span = 24 * 60,
): Crossing {
  const found: Crossing = {}
  let last = height(from) - level
  for (let minute = 10; minute <= span; minute += 10) {
    const time = from + minute * MINUTE
    const now = height(time) - level
    if (last < 0 !== now < 0) {
      let [low, high] = [time - 10 * MINUTE, time]
      for (let i = 0; i < 8; i++) {
        const middle = (low + high) / 2
        if (height(middle) - level < 0 === last < 0) low = middle
        else high = middle
      }
      if (now > 0) found.rise ??= high
      else found.set ??= high
    }
    last = now
  }
  return found
}

/** 해가 뜨고 지는 높이: 대기가 빛을 휘게 하고 해에 크기가 있어 −0.833도 */
export const sunTimes = (place: LatLon, from: number) =>
  crossings((time) => sunAltitude(place, time), from, -0.833)
export const moonTimes = (place: LatLon, from: number) =>
  // 달은 날마다 50분쯤 늦게 떠서 하루 안에 뜨거나 지지 않는 날이 있음
  crossings((time) => moonAltitude(place, time), from, -0.25, 30 * 60)

/** 달의 모양: 밝은 넓이(0~1)와 차는 중인지 */
export function moonPhase(time: number) {
  const sun = latLonToVector3(sunUnder(time))
  const gap = (at: number) => {
    const moon = latLonToVector3(moonUnder(at))
    return Math.acos(
      Math.min(
        1,
        Math.max(-1, sun[0] * moon[0] + sun[1] * moon[1] + sun[2] * moon[2]),
      ),
    )
  }
  const now = gap(time)
  const moonEast =
    ((moonUnder(time).lon - sunUnder(time).lon + 540) % 360) - 180
  // 달이 해의 동쪽에 있으면(해보다 나중에 지면) 차는 중
  return { lit: (1 - Math.cos(now)) / 2, waxing: moonEast > 0 }
}

// ── 위성 ──

/** [이름, 기준 시각, 하루 공전 수, 이심률, 경사, 승교점 적경, 근지점 편각, 평균 근점 이각, 저항] */
export type OrbitRow = readonly [
  string,
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
]
/** 목록의 부호 같은 이름을 사람이 아는 이름으로 */
export function satelliteName(name: string): Text {
  if (/^ISS \(Z/.test(name))
    return { ko: '국제우주정거장', en: 'International Space Station' }
  if (/^CSS \(T/.test(name))
    return { ko: '톈궁 우주 정거장', en: 'Tiangong space station' }
  const rocket = /^(.+?)\s+R\/B/.exec(name)
  return rocket
    ? { ko: `로켓 윗단 (${rocket[1]})`, en: `Rocket stage (${rocket[1]})` }
    : { ko: name, en: name }
}
const MU = 398600.4418
const EARTH = 6378.137
const J2 = 1.08262668e-3

/**
 * 궤도 요소에서 지구 중심 좌표(km, 적도 좌표계)를 구함.
 * 지구가 납작해 궤도면이 천천히 도는 것(J2)까지만 셈. 며칠 안에서는 몇 초 차이라 "언제쯤 지나가는지"에 넉넉함
 */
export function orbitAt(row: OrbitRow, time: number) {
  const [, epoch, motion, e, incline, node, perigee, anomaly] = row
  const n = (motion * 2 * Math.PI) / 86400
  const a = Math.cbrt(MU / (n * n))
  const i = incline * DEG
  const p = a * (1 - e * e)
  const drift = 1.5 * J2 * (EARTH / p) ** 2 * n
  const stamp = /Z$/.test(epoch) ? epoch : `${epoch}Z`
  const t = (time - Date.parse(stamp)) / 1000
  const big = node * DEG - drift * Math.cos(i) * t
  const small = perigee * DEG + drift * (2 - 2.5 * Math.sin(i) ** 2) * t
  const mean =
    anomaly * DEG +
    (n + drift * Math.sqrt(1 - e * e) * (1 - 1.5 * Math.sin(i) ** 2)) * t
  let E = mean
  for (let k = 0; k < 6; k++)
    E -= (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E))
  const x = a * (Math.cos(E) - e)
  const y = a * Math.sqrt(1 - e * e) * Math.sin(E)
  const u = Math.cos(small) * x - Math.sin(small) * y
  const v = Math.sin(small) * x + Math.cos(small) * y
  return [
    Math.cos(big) * u - Math.sin(big) * Math.cos(i) * v,
    Math.sin(big) * u + Math.cos(big) * Math.cos(i) * v,
    Math.sin(i) * v,
  ] as const
}

/** 위성 바로 아래의 땅과 높이(km) */
export function satellitePlace(row: OrbitRow, time: number) {
  const [x, y, z] = orbitAt(row, time)
  const r = Math.hypot(x, y, z)
  const under = equatorialToLatLon(
    Math.atan2(y, x) / DEG,
    Math.asin(z / r) / DEG,
    starTime(time),
  )
  return { ...under, height: r - EARTH }
}

export interface Pass {
  name: string
  start: number
  end: number
  /** 가장 높이 뜬 때의 높이(도) */
  top: number
  from: number
  to: number
}

/**
 * hours 안에 맨눈으로 볼 수 있는 통과: 위성은 햇빛을 받고, 땅은 어둡고(해가 −6도 아래), 10도보다 높을 때.
 * 한 바퀴에 90분쯤이라 30초 간격이면 놓치지 않음
 */
export function visiblePasses(
  rows: readonly OrbitRow[],
  place: LatLon,
  from: number,
  hours: number,
): Pass[] {
  const ground = latLonToVector3(place)
  const passes: Pass[] = []
  const end = from + hours * 60 * MINUTE
  const step = 30_000
  // 어두운 시각만 미리 골라 둠
  const dark: number[] = []
  for (let time = from; time < end; time += step)
    if (sunAltitude(place, time) < -6) dark.push(time)
  for (const row of rows) {
    // 높은 궤도는 너무 어두워 뺌
    if (row[2] < 11.5) continue
    let now: Pass | undefined
    let previous = 0
    for (const time of dark) {
      const where = satellitePlace(row, time)
      const gap = Math.acos(
        Math.min(
          1,
          ((v) => v[0] * ground[0] + v[1] * ground[1] + v[2] * ground[2])(
            latLonToVector3(where),
          ),
        ),
      )
      const r = (EARTH + where.height) / EARTH
      const high = Math.atan2(Math.cos(gap) - 1 / r, Math.sin(gap)) / DEG
      const seen = high > 10 && sunlit(where, r, time)
      if (now && (!seen || time - previous > step * 1.5)) {
        if (now.end - now.start >= 60_000 && now.top > 20) passes.push(now)
        now = undefined
      }
      if (seen) {
        const way = azimuth(place, where)
        now ??= {
          name: row[0],
          start: time,
          end: time,
          top: high,
          from: way,
          to: way,
        }
        now.end = time
        now.to = way
        now.top = Math.max(now.top, high)
      }
      previous = time
    }
  }
  // 한 위성은 가장 높이 뜨는 통과만, 그 가운데 높은 열둘(정거장은 늘)
  const station = (pass: Pass) => /^ISS|^CSS/.test(pass.name)
  const best = new Map<string, Pass>()
  for (const pass of passes)
    if (station(pass)) best.set(`${pass.name}${pass.start}`, pass)
    else if (pass.top > (best.get(pass.name)?.top ?? 45))
      best.set(pass.name, pass)
  return [...best.values()]
    .sort((a, b) => Number(station(b)) - Number(station(a)) || b.top - a.top)
    .slice(0, 12)
    .sort((a, b) => a.start - b.start)
}

/** 지구 그림자 밖인지: 해와 등지는 쪽의 지구 반지름 원기둥으로 봄 */
function sunlit(under: LatLon, r: number, time: number) {
  const s = latLonToVector3(sunUnder(time))
  const p = latLonToVector3(under, r)
  const along = s[0] * p[0] + s[1] * p[1] + s[2] * p[2]
  return along > 0 || r * r - along * along > 1
}
