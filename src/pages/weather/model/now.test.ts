import { describe, expect, it } from 'vitest'
import {
  airAt,
  alertsAt,
  hazardOf,
  parseAlerts,
  parseCam,
  parseCams,
  parsePlanes,
  parseRadar,
  parseRoute,
  planeAt,
  readSparks,
  wanted,
} from './now'

const row = (more: Partial<Record<number, unknown>> = {}) =>
  Object.assign(
    ['71be1c', 'KAL085', 37.5, 127, 10_000, 250, 90, 0, 0, 5, 0, 30, 'HL-7611'],
    more,
  )

describe('비행기', () => {
  const sky = () =>
    parsePlanes({
      at: 1_798_880_000,
      types: ['B77W'],
      rows: [row(), ['깨진 줄']],
    })

  it('깨진 줄은 버리고 기종과 들은 시각을 풀어 적는다', () => {
    const { list, at } = sky()
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ call: 'KAL085', type: 'B77W', kind: 5 })
    expect(at - list[0].heard).toBe(30_000)
    expect(() => parsePlanes({ rows: [] })).toThrow()
  })

  it('들은 자리에서 가던 쪽으로 옮기고, 30분이 지나면 멈춘다', () => {
    const [plane] = sky().list
    expect(planeAt(plane, plane.heard)).toEqual({
      lat: expect.closeTo(37.5, 6),
      lon: expect.closeTo(127, 6),
    })
    // 초속 250m로 10분이면 150km, 동쪽으로 1.7도쯤
    const later = planeAt(plane, plane.heard + 600_000)
    expect(later.lon).toBeCloseTo(128.7, 1)
    expect(planeAt(plane, plane.heard + 9e6)).toEqual(
      planeAt(plane, plane.heard + 1_800_000),
    )
  })

  it('갈래와 편명·기종·등록 부호로 거른다', () => {
    const [plane] = sky().list
    expect(wanted(plane, [], '')).toBe(true)
    expect(wanted(plane, [4], '')).toBe(false)
    expect(wanted(plane, [5], 'kal')).toBe(true)
    expect(wanted(plane, [], 'b77')).toBe(true)
    expect(wanted(plane, [], 'hl 7611')).toBe(true)
    expect(wanted(plane, [], 'AAR')).toBe(false)
  })

  it('바깥 온도는 11km 위에서 영하 56도로 이어진다', () => {
    expect(airAt(0, 20)).toBe(20)
    expect(airAt(11_000, 20)).toBe(-56)
    expect(airAt(12_500, -10)).toBe(-56)
  })

  it('노선을 읽고, 모르는 모양이면 비운다', () => {
    const airport = (code: string) => ({
      iata_code: code,
      municipality: code,
      latitude: 1,
      longitude: 2,
    })
    expect(
      parseRoute({
        response: {
          flightroute: {
            airline: { name: 'Korean Air' },
            origin: airport('ICN'),
            destination: airport('JFK'),
          },
        },
      }),
    ).toMatchObject({ airline: 'Korean Air', from: { code: 'ICN' } })
    expect(parseRoute({ response: 'unknown callsign' })).toBeNull()
  })
})

describe('기상 특보', () => {
  const square = [0, 0, 10, 0, 10, 10, 0, 10, 0, 0]
  const data = {
    at: 100,
    shapes: [[square]],
    rows: [
      [0, 1, 'Wind Advisory', '', 'A', 1, 2, 'us-noaa'],
      [0, 3, 'Heavy snow', '', 'A', 1, 2, 'us-noaa'],
      [7, 1, '모양 없음', '', '', 1, 2, 'us'],
    ],
  }
  it('누른 자리를 덮은 특보를 센 것부터 준다', () => {
    const { list } = parseAlerts(data)
    expect(list).toHaveLength(2)
    expect(alertsAt(list, { lat: 5, lon: 5 }).map((a) => a.level)).toEqual([
      3, 1,
    ])
    expect(alertsAt(list, { lat: 5, lon: 15 })).toEqual([])
    expect(list[0].country).toBe('US')
    expect(() => parseAlerts(null)).toThrow()
  })
  it('나라마다 다른 이름을 같은 갈래로 묶는다', () => {
    expect(hazardOf('Aviso de vientos de nivel amarillo').ko).toBe('강풍')
    expect(hazardOf('HeavySnow Advisory').ko).toBe('눈')
    expect(hazardOf('Dense Fog Advisory').ko).toBe('안개')
    expect(hazardOf('Other dangers', 'Strong wind expected').ko).toBe('강풍')
    expect(hazardOf('Notice from the Met Office: terrain').ko).toBe(
      '그 밖의 위험',
    )
    expect(hazardOf('ColdWave Advisory').ko).toBe('추위')
    expect(hazardOf('???').ko).toBe('그 밖의 위험')
  })
})

describe('웹캠·번개·레이더', () => {
  const cam = {
    webcamId: 7,
    title: '오타루',
    status: 'active',
    location: { latitude: 43, longitude: 141 },
    images: { current: { preview: 'https://a.example/x.jpg' } },
    urls: { detail: 'javascript:alert(1)' },
    lastUpdatedOn: '2027-01-02T08:37:40.000Z',
  }
  it('쉬는 카메라는 빼고, https가 아닌 주소는 쓰지 않는다', () => {
    expect(
      parseCams({ webcams: [cam, { ...cam, status: 'inactive' }] }),
    ).toHaveLength(1)
    expect(parseCam(cam)).toMatchObject({
      image: 'https://a.example/x.jpg',
      link: undefined,
      taken: Date.parse('2027-01-02T08:37:40Z'),
    })
    expect(parseCams('없음')).toEqual([])
  })
  it('칠해진 칸만 번개의 자리가 되고, 붉을수록 세다', () => {
    const pixels = new Uint8ClampedArray(4 * 4)
    pixels.set([255, 255, 0, 255], 4)
    pixels.set([255, 0, 0, 255], 12)
    const sparks = readSparks(pixels, 2, { west: 100, north: 40, step: 1 })
    expect(sparks).toEqual([
      { lat: 39.5, lon: 101.5, strength: 0 },
      { lat: 38.5, lon: 101.5, strength: 1 },
    ])
  })
  it('레이더는 마지막 일곱 장만 쓰고, 이상한 주소는 거절한다', () => {
    const past = Array.from({ length: 12 }, (_, i) => ({
      time: i,
      path: `/v2/radar/${i}`,
    }))
    const frames = parseRadar({ host: 'https://t.example', radar: { past } })
    expect(frames).toHaveLength(7)
    expect(frames[6]).toEqual({
      time: 11_000,
      root: 'https://t.example/v2/radar/11',
    })
    expect(() =>
      parseRadar({ host: 'http://t.example', radar: { past } }),
    ).toThrow()
  })
})
