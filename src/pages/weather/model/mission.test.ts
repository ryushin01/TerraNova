// 우주 지도에서 이어지는 미션: 주소 읽기, 내릴 수 있는 시각, 자리의 판정과 점수.

import { beforeEach, describe, expect, it } from 'vitest'
import type { Meta, PointForecast } from './data'
import { finish, judge, keepBest, landingTimes, runFrom } from './mission'
import type { Run } from './mission'

const HOUR = 3_600_000
const START = Date.UTC(2027, 0, 2)
const meta: Meta = {
  run: new Date(START).toISOString(),
  steps: [0, 3, 240],
  layers: {},
  points: [],
  credit: '',
}
const run: Run = { mission: 'rescue', way: 'steady', hours: 60, points: 26 }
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
    const times = landingTimes(meta, run, START + 9 * HOUR)
    expect(times.map((time) => (time - START) / HOUR)).toEqual([
      69, 72, 75, 78, 81,
    ])
  })
  it('예보가 끝나는 때를 넘지 않고, 지난 표본이면 예보의 처음부터 센다', () => {
    const late = landingTimes(meta, { ...run, hours: 200 }, START + 60 * HOUR)
    expect(late.at(-1)).toBe(START + 240 * HOUR)
    const old = landingTimes(meta, run, START + 9000 * HOUR)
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
    const grade = (way: Run['way']) =>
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
