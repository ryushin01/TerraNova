// 우주 지도에서 이어지는 미션: 주소 읽기, 내릴 수 있는 시각, 자리의 판정과 점수.

import { beforeEach, describe, expect, it } from 'vitest'
import type { Meta, PointForecast } from './data'
import {
  blown,
  burstTime,
  canLaunch,
  dustPath,
  finish,
  finishDust,
  finishStorm,
  isAtRisk,
  judge,
  keepBest,
  launchAt,
  launchTimes,
  magneticLatitude,
  magneticRings,
  missionTimes,
  runFrom,
  watchAt,
  windiness,
} from './mission'
import type { Asteroid, Rescue, Storm } from './mission'

const HOUR = 3_600_000
const START = Date.UTC(2027, 0, 2)
const meta: Meta = {
  run: new Date(START).toISOString(),
  steps: [0, 3, 240],
  layers: {},
  points: [],
  credit: '',
}
const run: Rescue = { mission: 'rescue', way: 'steady', hours: 60, points: 26 }
const SEA = { lat: 15, lon: 148 }

/** 모든 시각이 같은 값인 지점 예보 */
function point(values: Record<string, number>, sea = SEA): PointForecast {
  const time = [START, START + 240 * HOUR]
  const all = {
    t: 20,
    td: 15,
    u: 0,
    v: 0,
    gust: 0,
    rain: 0,
    snow: 0,
    msl: 0,
    cloud: 0,
    cape: 0,
    wave: 1,
    ...values,
  }
  return {
    at: SEA,
    sea: { at: sea, around: [sea] },
    series: Object.fromEntries(
      Object.entries(all).map(([name, value]) => [
        name,
        { time, value: [value, value] },
      ]),
    ),
  }
}
const NOON = Date.UTC(2027, 0, 4, 2)

describe('미션 주소', () => {
  it('우주 지도가 넘긴 값을 읽는다', () => {
    expect(runFrom('?from=cosmos&mission=rescue&run=moon.fast.60.30')).toEqual({
      mission: 'rescue',
      way: 'fast',
      hours: 60,
      points: 30,
    })
  })
  it('우주 지도가 보내는 모든 판을 읽는다', () => {
    // Original Universe의 src/pages/cosmos/model/mission.ts와 같은 값. 한쪽을 고치면 함께 고침
    for (const query of [
      'mission=rescue&run=moon.fast.60.30',
      'mission=rescue&run=webb.slow.168.4',
      'mission=rescue&run=hubble.steady.36.26',
      'mission=storm&run=strong.k9.21.24',
      'mission=storm&run=middle.k8.32.16',
      'mission=storm&run=slow.k7.52.2',
      'mission=voyager&run=start.launch.24.0',
      'mission=asteroid&run=early.siberia.30.24',
      'mission=asteroid&run=long.sahara.48.8',
      'mission=asteroid&run=late.patagonia.72.24',
    ])
      expect(runFrom(`?from=cosmos&${query}`), query).toBeDefined()
  })
  it('모르는 값이나 범위를 벗어난 값이면 미션이 없는 것으로 본다', () => {
    for (const query of [
      '?mission=rescue',
      '?mission=ufo&run=moon.fast.60.30',
      '?mission=rescue&run=moon.warp.60.30',
      '?mission=rescue&run=moon.fast.999.30',
      '?mission=rescue&run=moon.fast.60.99',
    ])
      expect(runFrom(query), query).toBeUndefined()
  })
})

describe('내릴 수 있는 시각', () => {
  it('걸리는 시간 뒤부터 열두 시간을 세 시간마다 준다', () => {
    const times = missionTimes(meta, run, START + 9 * HOUR)
    expect(times.map((time) => (time - START) / HOUR)).toEqual([
      69, 72, 75, 78, 81,
    ])
  })
  it('예보가 끝나는 때를 넘지 않고, 지난 표본이면 예보의 처음부터 센다', () => {
    const late = missionTimes(meta, { ...run, hours: 200 }, START + 60 * HOUR)
    expect(late.at(-1)).toBe(START + 240 * HOUR)
    const old = missionTimes(meta, run, START + 9000 * HOUR)
    expect(old[0]).toBe(START + 60 * HOUR)
  })
})

describe('내릴 자리', () => {
  it('잔잔한 바다는 모두 좋음이고 우주에서 얻은 점수와 더한다', () => {
    const landing = judge(point({ u: 5 }), SEA, NOON, run, 200)
    expect(landing.checks.map((check) => check.grade)).toEqual(
      Array(5).fill('good'),
    )
    expect(finish(landing, run)).toEqual({ ending: 'safe', score: 96 })
  })
  it('땅이거나 고른 길로 닿지 않는 위도면 내릴 수 없다', () => {
    expect(judge(point({ wave: NaN }), SEA, NOON, run, 0).barred).toBe('land')
    const inland = point({}, { lat: 15, lon: 149 })
    expect(judge(inland, SEA, NOON, run, 0).barred).toBe('land')
    const north = { lat: 45, lon: 148 }
    expect(judge(point({}, north), north, NOON, run, 0).barred).toBe('far')
  })
  it('조금 넘으면 거칠게, 많이 넘으면 잃고 점수가 40을 넘지 못한다', () => {
    const rough = judge(point({ wave: 2.4 }), SEA, NOON, run, 200)
    expect(finish(rough, run)).toEqual({ ending: 'rough', score: 86 })
    const lost = judge(point({ u: 20 }), SEA, NOON, run, 200)
    expect(finish(lost, run)).toEqual({ ending: 'lost', score: 40 })
  })
  it('빨리 오는 길은 같은 바다에서도 더 까다롭다', () => {
    const windy = point({ u: 9 })
    const grade = (way: Rescue['way']) =>
      judge(windy, SEA, NOON, { ...run, way }, 200).checks[0].grade
    expect([grade('fast'), grade('steady')]).toEqual(['close', 'good'])
  })
  it('비가 쏟아지거나 불안정하면 위험, 밤이면 햇빛 점수가 없다', () => {
    const storm = judge(point({ rain: 480, cape: 2000 }), SEA, NOON, run, 2000)
    const grade = (id: string) =>
      storm.checks.find((check) => check.id === id)?.grade
    expect(grade('sky')).toBe('bad')
    expect(grade('ship')).toBe('bad')
    const night = judge(point({}), SEA, NOON + 12 * HOUR, run, 200)
    expect(night.checks.find(({ id }) => id === 'light')?.points).toBe(0)
  })
})

describe('태양 폭풍', () => {
  const storm: Storm = { mission: 'storm', kp: 8, hours: 32, points: 20 }
  const at = {
    chicago: { lat: 41.85, lon: -87.65 },
    irkutsk: { lat: 52.3, lon: 104.3 },
    hobart: { lat: -42.88, lon: 147.33 },
    stockholm: { lat: 59.33, lon: 18.07 },
    montreal: { lat: 45.5, lon: -73.6 },
    harbin: { lat: 45.75, lon: 126.65 },
  }
  it('주소에서 세기를 읽고, 모르는 세기는 버린다', () => {
    expect(runFrom('?mission=storm&run=mid.k8.32.20')).toEqual(storm)
    expect(runFrom('?mission=storm&run=mid.k3.32.20')).toBeUndefined()
    expect(runFrom('?mission=storm&run=mid.k8.32.40')).toBeUndefined()
  })
  it('자기 위도는 지도의 위도와 다르다: 시카고가 이르쿠츠크보다 높다', () => {
    expect(magneticLatitude(at.chicago)).toBeCloseTo(50.7, 0)
    expect(magneticLatitude(at.irkutsk)).toBeCloseTo(43.1, 0)
    expect(magneticLatitude(at.hobart)).toBeCloseTo(-49.6, 0)
  })
  it('세기가 어느 것이든 위험한 도시는 같은 네 곳이다', () => {
    for (const kp of [7, 8, 9] as const) {
      const strong = { ...storm, kp }
      const risky = Object.entries(at).filter(([, place]) =>
        isAtRisk(place, strong),
      )
      expect(risky.map(([name]) => name)).toEqual([
        'chicago',
        'hobart',
        'stockholm',
        'montreal',
      ])
    }
  })
  it('고리는 남북 둘이고 어느 점이나 그 자기 위도다', () => {
    const [north, south] = magneticRings(50)
    for (const place of north) expect(magneticLatitude(place)).toBeCloseTo(50)
    for (const place of south) expect(magneticLatitude(place)).toBeCloseTo(-50)
  })
  const warned = [at.chicago, at.hobart, at.stockholm, at.montreal]
  // 1월 정오(UTC)의 알래스카는 밤
  const alaska = { lat: 64.8, lon: -147.7 }
  const night = Date.UTC(2027, 0, 3, 12)
  it('맑은 밤의 고리 안이면 온전히 보고, 낮이나 구름이면 60점을 넘지 못한다', () => {
    const clear = watchAt(point({ cloud: 10 }), alaska, night, storm)
    expect(finishStorm(warned, clear, storm)).toEqual({
      ending: 'bright',
      right: 4,
      score: 96,
    })
    const cloudy = watchAt(point({ cloud: 90 }), alaska, night, storm)
    expect(finishStorm(warned, cloudy, storm)).toMatchObject({
      ending: 'dark',
      score: 60,
    })
    const noon = watchAt(point({ cloud: 10 }), SEA, NOON, storm)
    expect(noon.map((one) => one.grade)).toEqual(['bad', 'good', 'bad'])
  })
  it('잘못 고른 도시는 점수가 없고, 구름이 반쯤이면 어렴풋이 본다', () => {
    const half = watchAt(point({ cloud: 50 }), alaska, night, storm)
    expect(
      finishStorm([at.chicago, at.irkutsk, at.harbin, at.hobart], half, storm),
    ).toEqual({ ending: 'faint', right: 2, score: 70 })
  })
})

describe('보이저의 길', () => {
  const noon = Date.UTC(2027, 0, 3, 15)
  const grades = (rules: ReturnType<typeof launchAt>) =>
    Object.fromEntries(rules.map((rule) => [rule.id, rule.grade]))
  it('내일부터 닷새를 세 시간마다 고를 수 있고, 예보가 끝나면 거기까지다', () => {
    const times = launchTimes(meta, START)
    expect(times[0]).toBe(START + 24 * HOUR)
    expect(times.at(-1)).toBe(START + 144 * HOUR)
    expect(launchTimes(meta, START + 200 * HOUR).at(-1)).toBe(
      START + 240 * HOUR,
    )
  })
  it('맑은 아침이면 32점을 모두 얻고 쏠 수 있다', () => {
    const rules = launchAt(point({ gust: 5 }), noon)
    expect(canLaunch(rules)).toBe(true)
    expect(rules.reduce((sum, rule) => sum + rule.points, 0)).toBe(32)
  })
  it('밤이거나 바람·비·번개가 위험하면 쏠 수 없고, 구름만 많은 것은 괜찮다', () => {
    const at = (values: Record<string, number>, time = noon) =>
      launchAt(point(values), time)
    expect(canLaunch(at({}, noon + 9 * HOUR))).toBe(false)
    expect(canLaunch(at({ gust: 18 }))).toBe(false)
    expect(canLaunch(at({ cape: 1500 }))).toBe(false)
    expect(canLaunch(at({ cloud: 100 }))).toBe(true)
    expect(grades(at({ gust: 12, cloud: 60 }))).toMatchObject({
      gust: 'close',
      cloud: 'close',
    })
  })
  it('지구에서 시작하므로 주소의 점수는 쓰지 않는다', () => {
    expect(runFrom('?mission=voyager&run=start.launch.24.9')).toEqual({
      mission: 'voyager',
      hours: 24,
      points: 0,
    })
  })
})

describe('소행성 막기', () => {
  const rock: Asteroid = {
    mission: 'asteroid',
    site: 'sahara',
    hours: 48,
    points: 24,
  }
  it('주소에서 터지는 곳을 읽고, 모르는 곳은 버린다', () => {
    expect(runFrom('?mission=asteroid&run=long.sahara.48.24')).toEqual(rock)
    expect(runFrom('?mission=asteroid&run=long.seoul.48.24')).toBeUndefined()
    expect(runFrom('?mission=asteroid&run=long.sahara.48.30')).toBeUndefined()
  })
  it('먼지가 떠가는 하루가 예보 안에 들게 터지는 때를 잡는다', () => {
    expect(burstTime(meta, rock, START)).toBe(START + 48 * HOUR)
    expect(burstTime(meta, rock, START + 220 * HOUR)).toBe(START + 216 * HOUR)
  })
  it('서풍이면 동쪽으로, 높은 위도일수록 경도를 더 많이 넘는다', async () => {
    const west = () => Promise.resolve([5, 0] as const)
    const path = await dustPath({ lat: 20, lon: 8 }, START, west)
    expect(path).toHaveLength(9)
    const end = path[8]
    expect(end.lat).toBeCloseTo(20)
    // 5m/s의 1.5배로 24시간이면 648km
    expect((end.lon - 8) * 111.2 * Math.cos((20 * Math.PI) / 180)).toBeCloseTo(
      648,
      0,
    )
    const [, north] = await dustPath({ lat: 65, lon: 8 }, START, west)
    expect(north.lon).toBeGreaterThan(path[1].lon)
  })
  it('날짜 변경선을 넘어도 경도가 이어진다', () => {
    expect(blown({ lat: 0, lon: 179 }, [20, 0], 3).lon).toBeLessThan(-178)
  })
  it('가까울수록 점수가 높고, 120km 안이면 모두 얻는다', () => {
    const end = { lat: 20, lon: 10 }
    expect(finishDust({ lat: 20.5, lon: 10 }, end, rock)).toMatchObject({
      ending: 'close',
      score: 100,
    })
    expect(finishDust({ lat: 25, lon: 10 }, end, rock).ending).toBe('near')
    expect(finishDust({ lat: 40, lon: 10 }, end, rock)).toMatchObject({
      ending: 'far',
      points: 0,
      score: 24,
    })
  })
  it('평균 바람을 재고, 빈 값이면 0으로 본다', () => {
    expect(windiness(point({ u: 3, v: 4 }), START)).toBeCloseTo(5)
    expect(windiness(point({ u: NaN }), START)).toBe(0)
  })
})

describe('가장 좋은 점수', () => {
  beforeEach(() => window.localStorage.clear())
  it('더 좋을 때만 바꾸고, 깨진 저장값도 견딘다', () => {
    expect(keepBest('rescue', 70)).toBe(70)
    expect(keepBest('rescue', 50)).toBe(70)
    expect(keepBest('rescue', 90)).toBe(90)
    window.localStorage.setItem('terranova:missions', '{깨짐')
    expect(keepBest('rescue', 30)).toBe(30)
  })
})
