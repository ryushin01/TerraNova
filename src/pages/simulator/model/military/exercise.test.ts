// exercise.ts의 테스트입니다. 검사하는 주제: 훈련 장면 대형 / 훈련 장면 편성 / 재해·낮밤과 훈련 / 함재 헬기 / 훈련 요약.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.
// toBeCloseTo: 소수 계산은 오차가 있어(0.1 + 0.2 ≠ 0.3) 정확히 같은지가 아니라 "충분히 가까운지"를 봅니다.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { distanceKm, latLonToVector3, vector3ToLatLon } from '@/shared/lib'
import type { LatLon, Vec3 } from '@/shared/lib'
import type { TrafficConditions } from '../traffic/disruption'
import { START_YEAR } from '../world/time'
import {
  EXERCISES,
  EXERCISE_FLEETS,
  EXERCISE_FLIGHTS,
  EXERCISE_FORMATIONS,
  HELO_PATROL_M,
  HELO_TIMES,
  exerciseConditions,
  exerciseReports,
  exerciseRoster,
  exerciseSlots,
  flightHold,
  newHelo,
  patrolOffset,
  rotate,
  rotationBetween,
  stepHelo,
  sunDirection,
  sunElevation,
} from './exercise'
import type { HeloState } from './exercise'
import { racetrackPoints } from './motion'
import { AIRCRAFT } from './units'

const calm: TrafficConditions = {
  closedAirports: new Set(),
  closedPorts: new Set(),
  ash: [],
  storms: [],
  polarReroute: false,
  launchHold: false,
}

/** 한국 정오(시작 시각)의 태양 방향 */
const sun = sunDirection({
  year: START_YEAR,
  speed: 'hour',
  heldHour: 3,
  running: false,
})
if (!sun) throw new Error('태양 방향 없음')
const noon: Vec3 = sun
/** 그 반대쪽 (한반도가 밤) */
const midnight: Vec3 = [-noon[0], -noon[1], -noon[2]]

const grid = readFileSync(resolve('public/textures/land-elevation-512x256.u8'))
function isSea({ lat, lon }: LatLon): boolean {
  const row = Math.min(255, Math.max(0, Math.floor(((90 - lat) / 180) * 256)))
  const col = (((Math.floor(((lon + 180) / 360) * 512) % 512) + 512) % 512) | 0
  return grid[row * 512 + col] === 0
}

describe('훈련 장면 대형', () => {
  it('모든 대형은 n기 자리를 주고, 어느 두 기도 500m보다 가깝지 않다', () => {
    for (const formation of EXERCISE_FORMATIONS)
      for (let n = 2; n <= 10; n++) {
        const slots = exerciseSlots(formation, n)
        expect(slots, `${formation} ${n}`).toHaveLength(n)
        for (let a = 0; a < n; a++)
          for (let b = a + 1; b < n; b++)
            expect(
              Math.hypot(slots[a][0] - slots[b][0], slots[a][1] - slots[b][1]),
              `${formation} ${n}`,
            ).toBeGreaterThanOrEqual(500)
      }
  })

  it('V자는 편대장 뒤로 좌우 대칭, 다이아몬드 4기는 마름모, 횡대는 같은 앞뒤 위치', () => {
    const wedge = exerciseSlots('wedge', 7)
    expect(wedge[0]).toEqual([0, 0])
    for (let k = 1; k < 7; k += 2) {
      expect(wedge[k][0]).toBeCloseTo(-wedge[k + 1][0])
      expect(wedge[k][1]).toBeCloseTo(wedge[k + 1][1])
      expect(wedge[k][1]).toBeLessThan(0)
    }
    expect(exerciseSlots('diamond', 4)).toEqual([
      [0, 0],
      [-1000, -1000],
      [1000, -1000],
      [0, -2000],
    ])
    for (const [, y] of exerciseSlots('line-abreast', 8)) expect(y).toBe(0)
  })

  it('공중급유: 기다릴 때는 급유기 뒤 양옆, 급유 중에는 1번 수유기가 붐 바로 뒤', () => {
    const wait = exerciseSlots('refuel-wait', 4)
    const contact = exerciseSlots('refuel-contact', 4)
    expect(wait.slice(1).every(([x]) => x !== 0)).toBe(true)
    expect(contact[1][0]).toBe(0)
    expect(contact[1][1]).toBeLessThan(0)
  })

  it('분산(브레이크)은 가운데에서 고르게 퍼짐', () => {
    const slots = exerciseSlots('break', 8)
    const center = [0, -1000]
    const r = slots.map(([x, y]) => Math.hypot(x - center[0], y - center[1]))
    for (const v of r) expect(v).toBeCloseTo(r[0])
  })
})

describe('훈련 장면 편성', () => {
  it('대한민국 상공: 곡예 비행 편대(훈련기 8기, 연막, 낮에만)와 4개 기종 혼성 편대', () => {
    const korea = EXERCISE_FLIGHTS.filter((f) => f.exercise === 'korea')
    const team = korea.find((f) => f.smoke)
    expect(team?.aircraft).toEqual(Array(8).fill('trainer'))
    expect(team?.daylightOnly).toBe(true)
    expect(team?.drill).toEqual(
      expect.arrayContaining(['wedge', 'diamond', 'line-abreast']),
    )
    const mixed = korea.find((f) => !f.smoke)
    expect(new Set(mixed?.aircraft).size).toBe(4)
    // 경로 가운데가 한반도 위
    for (const f of korea) {
      expect(f.track.center.lat).toBeGreaterThan(34)
      expect(f.track.center.lat).toBeLessThan(39)
      expect(f.track.center.lon).toBeGreaterThan(126)
      expect(f.track.center.lon).toBeLessThan(130)
    }
  })

  it('태평양: 항모 전단(호위함 포함)·헬기, 전투기·조기경보기·공중급유기·스텔스기 편대', () => {
    const pacific = EXERCISE_FLIGHTS.filter((f) => f.exercise === 'pacific')
    const types = new Set(pacific.flatMap((f) => f.aircraft))
    for (const t of ['aew', 'tanker', 'stealth-bomber', 'gen5'] as const)
      expect(types.has(t), t).toBe(true)
    const [group] = EXERCISE_FLEETS
    expect(group.ships.filter((s) => s.ship === 'carrier')).toHaveLength(1)
    expect(group.ships.filter((s) => s.ship === 'frigate')).toHaveLength(2)
    expect(group.helicopters).toBeGreaterThan(0)
    expect(AIRCRAFT.helicopter.family).toBe('MH-60')
  })

  it('항모 전단의 훈련 경로는 모두 바다 위', () => {
    for (const fleet of EXERCISE_FLEETS)
      for (const p of racetrackPoints(fleet.track, 24))
        expect(isSea(p), `${p.lat.toFixed(1)},${p.lon.toFixed(1)}`).toBe(true)
  })

  it('모든 경로가 장면의 재해 판정 반지름 안에 있다', () => {
    for (const f of [...EXERCISE_FLIGHTS, ...EXERCISE_FLEETS]) {
      const ex = EXERCISES[f.exercise]
      for (const p of racetrackPoints(f.track, 12))
        expect(distanceKm(p, ex.center), f.id).toBeLessThan(ex.radiusKm)
    }
  })

  it('작은 화면은 기체·헬기 수를 줄이고, 대형도 줄인 수로 계산한다', () => {
    const full = exerciseRoster(false)
    const compact = exerciseRoster(true)
    const count = (r: typeof full) =>
      r.flights.reduce((n, f) => n + f.aircraft.length, 0)
    expect(count(compact)).toBeLessThan(count(full))
    expect(compact.fleets[0].helicopters).toBeLessThan(
      full.fleets[0].helicopters,
    )
    const team = compact.flights.find((f) => f.flight.smoke)
    expect(team?.group.slotsOf('diamond')).toHaveLength(
      team?.aircraft.length ?? 0,
    )
  })
})

describe('재해·낮밤과 훈련', () => {
  it('평소 한국 낮에는 모두 진행', () => {
    const c = exerciseConditions(calm, noon)
    expect(c.korea).toEqual({
      air: null,
      display: null,
      helo: null,
      shift: null,
    })
    expect(c.pacific.air).toBeNull()
  })

  it('하루가 화면 1초로 지나가며 재생 중이면 낮밤 규칙을 쓰지 않음 (깜빡임 방지)', () => {
    expect(
      sunDirection({
        year: START_YEAR,
        speed: 'day',
        heldHour: 3,
        running: true,
      }),
    ).toBeNull()
    expect(exerciseConditions(calm, null).korea.display).toBeNull()
    expect(
      sunDirection({
        year: START_YEAR,
        speed: 'day',
        heldHour: 3,
        running: false,
      }),
    ).not.toBeNull()
  })

  it('밤이면 곡예 비행만 쉼 (전투기 편대는 그대로)', () => {
    expect(sunElevation(EXERCISES.korea.center, noon)).toBeGreaterThan(0)
    const c = exerciseConditions(calm, midnight)
    expect(c.korea.display).toBe('night')
    expect(c.korea.air).toBeNull()
    const [team, mixed] = EXERCISE_FLIGHTS
    expect(flightHold(team, c.korea)).toBe('night')
    expect(flightHold(mixed, c.korea)).toBeNull()
  })

  it('화산재 구역이 닿는 장면만 비행을 멈춤 (헬기 포함)', () => {
    const c = exerciseConditions(
      { ...calm, ash: [{ center: { lat: 19.4, lon: -155.3 }, radiusKm: 600 }] },
      noon,
    )
    expect(c.pacific.air).toBe('ash')
    expect(c.pacific.helo).toBe('ash')
    expect(c.korea.air).toBeNull()
  })

  it('강한 태양 폭풍(G4 이상)이면 모든 장면 비행을 멈춤', () => {
    const c = exerciseConditions({ ...calm, polarReroute: true }, noon)
    expect(c.korea.air).toBe('solar')
    expect(c.pacific.air).toBe('solar')
    expect(c.korea.display).toBe('solar')
  })

  it('태풍이 다가오면 장면을 태풍 반대쪽으로 옮기고, 헬기는 갑판에 둠', () => {
    const storm = { center: { lat: 14, lon: -161 }, radiusKm: 620 }
    const c = exerciseConditions({ ...calm, storms: [storm] }, noon)
    const shift = c.pacific.shift
    expect(shift).not.toBeNull()
    if (!shift) return
    expect(distanceKm(shift, storm.center)).toBeGreaterThan(
      storm.radiusKm + EXERCISES.pacific.radiusKm,
    )
    // 태풍이 남쪽이라 북쪽으로 옮김
    expect(shift.lat).toBeGreaterThan(EXERCISES.pacific.center.lat)
    expect(c.pacific.helo).toBe('storm')
    expect(c.pacific.air).toBeNull()
    expect(c.korea.shift).toBeNull()
  })

  it('장면 옮기기 회전은 원래 가운데를 옮긴 가운데로 보냄', () => {
    const from = latLonToVector3(EXERCISES.pacific.center)
    const to = latLonToVector3({ lat: 30, lon: -150 })
    const r = rotationBetween(from, to, { axis: [0, 0, 0], angle: 0 })
    const moved = vector3ToLatLon(rotate([...from], r))
    expect(moved.lat).toBeCloseTo(30)
    expect(moved.lon).toBeCloseTo(-150)
    expect(rotationBetween(from, from, r).angle).toBe(0)
  })
})

describe('함재 헬기', () => {
  const cycle =
    HELO_TIMES.deck + HELO_TIMES.lift + HELO_TIMES.patrol + HELO_TIMES.land
  const run = (h: HeloState, seconds: number, hold = false) => {
    for (let t = 0; t < seconds; t += 0.1) stepHelo(h, 0.1, hold)
    return h
  }

  it('갑판 → 이륙 → 꽃잎 정찰 → 착함을 되풀이', () => {
    const h = newHelo(0)
    const seen: string[] = []
    for (let t = 0; t < cycle + 1; t += 0.1) {
      stepHelo(h, 0.1, false)
      if (seen.at(-1) !== h.phase) seen.push(h.phase)
    }
    expect(seen).toEqual(['deck', 'lift', 'patrol', 'land', 'deck'])
  })

  it('정찰 경로는 함대 가운데에서 시작해 가운데로 돌아오고 반지름 안에 있음', () => {
    expect(patrolOffset(0)).toEqual([0, 0])
    const end = patrolOffset(1)
    expect(Math.hypot(end[0], end[1])).toBeLessThan(1e-6)
    for (let u = 0; u <= 1; u += 0.01) {
      const [x, y] = patrolOffset(u)
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(HELO_PATROL_M + 1e-6)
    }
  })

  it('정찰 중 비행을 멈추면 돌아와 내리고, 풀릴 때까지 갑판에서 기다림', () => {
    const h = run(newHelo(0), HELO_TIMES.deck + HELO_TIMES.lift + 5)
    expect(h.phase).toBe('patrol')
    stepHelo(h, 0.1, true)
    expect(h.phase).toBe('return')
    run(h, HELO_TIMES.return + HELO_TIMES.land + 30, true)
    expect(h.phase).toBe('deck')
    run(h, HELO_TIMES.deck, false)
    expect(h.phase).toBe('lift')
  })

  it('동작 줄이기(dt 0)면 그대로', () => {
    const h = newHelo(1)
    const before = { ...h }
    stepHelo(h, 0, false)
    expect(h).toEqual(before)
  })
})

describe('훈련 요약', () => {
  it('켠 장면의 수·대형·헬기 단계와 멈춤 까닭을 담음', () => {
    const roster = exerciseRoster(false)
    const reports = exerciseReports(
      { korea: true, pacific: false },
      roster,
      exerciseConditions(calm, midnight),
      0,
      ['patrol', 'deck'],
    )
    const [korea, pacific] = reports
    expect(korea.on).toBe(true)
    expect(korea.aircraft).toBe(16)
    expect(korea.display).toBe('night')
    expect(korea.formations[0]).toMatchObject({ from: 'wedge', to: 'wedge' })
    expect(pacific.on).toBe(false)
    expect(pacific.ships).toBe(7)
    expect(pacific.helos).toEqual(['patrol', 'deck'])
    expect(pacific.aircraft).toBe(20)
  })
})
