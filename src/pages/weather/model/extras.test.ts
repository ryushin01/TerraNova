// 공유 주소, 내 층 읽기, 파도타기, 평년, 물때 계산의 시험.

import { describe, expect, it } from 'vitest'
import { fromLink, toLink } from './link'
import { normalOn, rank, readNormals } from './normals'
import { readOwn } from './own'
import { breaker, shoreFacing, stars, windSide } from './surf'
import { parseTides, tideAt, tideSourceAt, tideTurns } from './tides'
import type { TideFile } from './tides'

describe('공유 주소', () => {
  it('자리·층·시각을 담고 그대로 되살린다', () => {
    const time = Date.UTC(2027, 0, 2, 3)
    const link = toLink('https://example.com/TerraNova/weather?from=cosmos', {
      place: { lat: 35.1796, lon: 129.0756 },
      layer: 'wave',
      overlay: 'rain',
      model: 'gfs',
      live: ['cyclones', 'quakes'],
      time,
      flat: true,
    })
    expect(link).toContain('at=35.180,129.076')
    expect(link).not.toContain('from=')
    expect(fromLink(new URL(link).search)).toEqual({
      place: { lat: 35.18, lon: 129.076 },
      layer: 'wave',
      overlay: 'rain',
      model: 'gfs',
      live: ['cyclones', 'quakes'],
      time,
      flat: true,
    })
    // 처음 값인 ECMWF는 주소에 적지 않음
    expect(toLink('https://example.com/', { model: 'ecmwf' })).not.toContain(
      'model',
    )
  })
  it('모르는 값과 범위를 벗어난 값은 버린다', () => {
    expect(
      fromLink(
        '?at=95,10&layer=ufo&model=ufo&over=wind&live=ufo&time=어제&map=3d',
      ),
    ).toEqual({})
    expect(fromLink('?at=,&layer=')).toEqual({})
  })
})

describe('내 층', () => {
  it('GeoJSON의 점·선·면을 읽는다', () => {
    const layer = readOwn(
      '여행.geojson',
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: '집' },
            geometry: { type: 'Point', coordinates: [127, 37.5] },
          },
          {
            type: 'Feature',
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [0, 0],
                  [1, 0],
                  [1, 1],
                  [0, 0],
                ],
              ],
            },
          },
        ],
      }),
    )
    expect(layer?.name).toBe('여행')
    expect(layer?.points).toEqual([{ lat: 37.5, lon: 127, name: '집' }])
    expect(layer?.ways).toHaveLength(1)
  })
  it('CSV의 위도·경도 칸을 찾고 따옴표 안의 쉼표를 지킨다', () => {
    const layer = readOwn(
      'a.csv',
      'name,lat,lon\n"서울, 중구",37.56,126.98\n틀린 줄,999,0\n',
    )
    expect(layer?.points).toEqual([
      { lat: 37.56, lon: 126.98, name: '서울, 중구' },
    ])
  })
  it('KML과 GPX를 읽는다', () => {
    expect(
      readOwn(
        'a.kml',
        '<kml><Placemark><name>산</name><Point><coordinates>128.4,38.1,1708</coordinates></Point></Placemark></kml>',
      )?.points,
    ).toEqual([{ lat: 38.1, lon: 128.4, name: '산' }])
    expect(
      readOwn(
        'a.gpx',
        '<gpx><trk><trkseg><trkpt lat="37" lon="127"/><trkpt lat="37.1" lon="127.1"/></trkseg></trk></gpx>',
      )?.ways,
    ).toEqual([
      [
        { lat: 37, lon: 127, name: undefined },
        { lat: 37.1, lon: 127.1, name: undefined },
      ],
    ])
  })
  it('위치가 없는 파일은 받지 않는다', () => {
    expect(readOwn('a.csv', '이름,값\n가,1')).toBeUndefined()
    expect(readOwn('a.json', '{ 깨진')).toBeUndefined()
    expect(readOwn('a.kml', '<kml><깨진')).toBeUndefined()
  })
})

describe('파도타기', () => {
  it('해안을 등진 쪽에서 오는 너울은 닿지 않는다', () => {
    expect(breaker(2, 12, 290, 106)).toBe(0)
    expect(breaker(2, 12, 106, 106)).toBeGreaterThan(2)
  })
  it('바닷바람이 별을 깎는다', () => {
    expect(windSide(280, 106)).toBe('offshore')
    expect(windSide(100, 106)).toBe('onshore')
    expect(stars(1.5, 12, 12, 'onshore')).toBeLessThan(
      stars(1.5, 12, 12, 'offshore'),
    )
  })
  it('동쪽에만 바다가 있으면 동쪽을 본다', () => {
    const place = { lat: 0, lon: 0 }
    const east = [-1, 0, 1].map((lat) => ({ lat, lon: 1 }))
    expect(shoreFacing(place, east)).toBeCloseTo(90)
    // 섬처럼 사방이 바다면 정하지 않음
    expect(
      shoreFacing(place, [...east, ...east.map((at) => ({ ...at, lon: -1 }))]),
    ).toBeUndefined()
  })
})

describe('평년', () => {
  it('달 가운데에서는 그 달의 값, 그 사이는 이은 값', () => {
    const tile = new Uint8Array(8 * 12 * 100)
    // 1월 최고 평균 3도, 2월 7도 → (값 + 70.5) * 2
    tile.fill((3 + 70.5) * 2, 0, 100)
    tile.fill((7 + 70.5) * 2, 100, 200)
    const months = readNormals(tile.buffer, { lat: 37.5, lon: 127 })
    expect(months?.[0].high).toBe(3)
    if (!months) return
    const middle = Date.UTC(2027, 0, 1) + 15.5 * 86_400_000
    expect(normalOn(months, middle).high).toBeCloseTo(3)
    expect(normalOn(months, Date.UTC(2027, 1, 1)).high).toBeCloseTo(5, 0)
  })
  it('바다뿐인 칸은 없는 값', () => {
    expect(
      readNormals(new Uint8Array(9600).buffer, { lat: 0, lon: 0 }),
    ).toBeUndefined()
  })
  it('흔한 범위 밖을 알아본다', () => {
    const normal = {
      high: 3,
      highLow: -3,
      highHigh: 9,
      highRare: 12,
      low: -4,
      lowLow: -10,
      lowHigh: 2,
      lowRare: -15,
    }
    expect(rank(-7, normal)).toBe('cold')
    expect(rank(5, normal)).toBe('usual')
    expect(rank(10, normal)).toBe('hot')
    expect(rank(13, normal)).toBe('rareHot')
  })
})

describe('물때', () => {
  const names = ['M2']
  it('M2만 있으면 12시간 25분마다 만조가 온다', () => {
    const height = (time: number) => tideAt(names, [1000, 0], time)
    const highs = tideTurns(height, Date.UTC(2027, 0, 2), 72).filter(
      (turn) => turn.high,
    )
    expect(highs.length).toBeGreaterThan(4)
    expect((highs[1].time - highs[0].time) / 60_000).toBeCloseTo(745.2, 0)
    expect(highs[0].height).toBeCloseTo(1, 1)
  })
  it('모르는 분조가 섞인 파일은 쓰지 않는다', () => {
    expect(parseTides({ names: ['M2', 'X9'], gauges: [] })).toBeNull()
  })
  it('보스턴의 만조·간조가 미국 해양대기청의 예측과 3분·10cm 안에서 맞는다', () => {
    // TICON-4의 보스턴 상수. 예측은 NOAA CO-OPS 8443970, 2027-01-02(UTC), 평균 해수면 기준
    const boston = [
      1367, 110, 216, 146, 306, 79, 60, 145, 141, 206, 114, 188, 46, 204, 20,
      171, 66, 87, 40, 56, 22, 26, 9, 70,
    ]
    const all = 'M2 S2 N2 K2 K1 O1 P1 Q1 NU2 2N2 M4 MS4'.split(' ')
    const turns = tideTurns(
      (time) => tideAt(all, boston, time),
      Date.UTC(2027, 0, 2),
      20,
    )
    const official: [string, number][] = [
      ['05:25', -1.242],
      ['11:49', 1.333],
      ['18:13', -1.358],
    ]
    expect(turns).toHaveLength(official.length)
    turns.forEach((turn, i) => {
      const [at, height] = official[i]
      const gap = turn.time - Date.parse(`2027-01-02T${at}:00Z`)
      expect(Math.abs(gap) / 60_000).toBeLessThan(3)
      expect(Math.abs(turn.height - height)).toBeLessThan(0.1)
    })
  })
  it('가까운 검조소, 모형, 먼 검조소의 차례로 고른다', () => {
    const place = { lat: 35, lon: 129 }
    const file = (...rows: [string, number][]): TideFile => ({
      names,
      gauges: rows.map(([name, lat]) => [name, lat, 129, [1, 0]]),
    })
    expect(tideSourceAt(file(['곁', 35.1], ['', 35.05]), place)?.gauge).toBe(
      '곁',
    )
    const model = tideSourceAt(file(['멂', 35.45], ['', 35.05]), place)
    expect(model?.away).toBeLessThan(10)
    expect(model?.gauge).toBeUndefined()
    expect(tideSourceAt(file(['멂', 35.45]), place)?.gauge).toBe('멂')
    expect(tideSourceAt(null, place)).toBeUndefined()
  })
})
