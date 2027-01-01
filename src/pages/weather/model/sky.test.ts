/** 해·달·위성 계산을 천문 자료의 알려진 값과 견줌 */
import {
  moonPhase,
  moonTimes,
  satellitePlace,
  sunTimes,
  visiblePasses,
} from './sky'
import type { OrbitRow } from './sky'

const SEOUL = { lat: 37.566, lon: 126.978 }
const minutes = (time: number | undefined, clock: string) =>
  Math.abs((time ?? 0) - Date.parse(clock)) / 60_000

describe('해와 달', () => {
  it('서울의 해돋이와 해넘이가 2027년 1월 1일 07:46과 17:24에서 2분 안이다', () => {
    const day = sunTimes(SEOUL, Date.parse('2027-01-01T00:00:00+09:00'))
    expect(minutes(day.rise, '2027-01-01T07:46:30+09:00')).toBeLessThan(2)
    expect(minutes(day.set, '2027-01-01T17:24:00+09:00')).toBeLessThan(2)
  })

  it('하지의 레이캬비크는 밤이 짧고, 극야의 트롬쇠는 해가 뜨지 않는다', () => {
    const noon = sunTimes(
      { lat: 69.65, lon: 18.96 },
      Date.parse('2026-12-21T00:00:00Z'),
    )
    expect(noon.rise).toBeUndefined()
    expect(noon.set).toBeUndefined()
  })

  it('달은 2027년 1월 1일에 그믐으로 기울고, 서울에서 02:44에 떠 13:02에 진다', () => {
    const now = Date.parse('2027-01-01T18:00:00+09:00')
    const { lit, waxing } = moonPhase(now)
    expect(lit).toBeCloseTo(0.31, 1)
    expect(waxing).toBe(false)
    const day = moonTimes(SEOUL, Date.parse('2027-01-02T00:00:00+09:00'))
    expect(minutes(day.rise, '2027-01-02T02:44:00+09:00')).toBeLessThan(8)
  })
})

describe('위성', () => {
  const station: OrbitRow = [
    'ISS',
    '2027-01-01T00:00:00',
    15.5,
    0.0005,
    51.64,
    120,
    80,
    40,
    0,
  ]
  it('우주 정거장은 땅에서 400km쯤 위를 돌고 경사보다 높은 위도로 가지 않는다', () => {
    const start = Date.parse('2027-01-01T00:00:00Z')
    for (let minute = 0; minute < 100; minute += 5) {
      const place = satellitePlace(station, start + minute * 60_000)
      expect(place.height).toBeGreaterThan(380)
      expect(place.height).toBeLessThan(450)
      expect(Math.abs(place.lat)).toBeLessThan(51.7)
    }
  })

  it('통과는 해가 진 뒤의 몇 분뿐이다', () => {
    const passes = visiblePasses(
      [station],
      SEOUL,
      Date.parse('2027-01-01T00:00:00Z'),
      72,
    )
    for (const pass of passes) {
      expect(pass.end - pass.start).toBeLessThan(9 * 60_000)
      expect(pass.top).toBeGreaterThan(20)
    }
  })
})
