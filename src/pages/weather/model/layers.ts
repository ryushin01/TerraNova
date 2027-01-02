// 지구본에 입히는 날씨 층의 목록: 이름, 자료 묶음, 단위, 색 막대.
// 색 막대의 범위와 색은 참고한 화면에서 잰 값입니다(docs/WEATHER-REFERENCE.md).

import type { Text } from './text'

/** 흐르는 줄을 그릴 바람 자료 */
export type Flow = 'wind' | 'wind100' | 'jet' | 'vortex'
export type LayerGroup = 'weather' | 'sea' | 'upper'

export interface Layer {
  id: string
  name: Text
  /** 자료 폴더 이름(public/weather/data/f/<이름>). 비어 있으면 자료 없이 지구만 */
  source?: string
  group: LayerGroup
  unit: Unit
  /** 색 막대의 양 끝(원래 단위) */
  low: number
  high: number
  /** 색과 자리: '색[/불투명도] 퍼센트, …'. 퍼센트를 적지 않으면 고르게 나눔 */
  colors: string
  /** 막대 아래에 적을 값 */
  marks: readonly number[]
  /** 값이 작으면 투명하게: [안 보이기 시작, 다 보임] */
  fade?: readonly [number, number]
  flow?: Flow
  /** 등치선 간격 */
  contour?: number
  note?: Text
}

/** 단위의 종류. 화면 표기와 바꾸기는 units.ts가 맡음 */
export type Unit =
  | 'temp'
  | 'rain'
  | 'snow'
  | 'speed'
  | 'pressure'
  | 'percent'
  | 'depth'
  | 'vapour'
  | 'sun'
  | 'energy'
  | 'height'
  | 'decametre'
  | 'vorticity'
  | 'wave'
  | 'tide'
  | 'second'
  | 'difference'
  | 'distance'
  | 'none'

const TEMP =
  'f2f0ff 0, 9b8cff 15.8, 4f6fe0 28.4, 3aa0e6 38.9, 5ad0d6 47.4, 7ee08f 55.8, e8e46a 64.2, f7a34b 72.6, ef5b3b 81.1, b2183b 91.6, 5c0a29 100'
const WIND =
  '5a6fc4 0, 3f8fd6 6.7, 33b1c4 13.3, 3fbf8a 20, 9bcf4f 28, e3cf4a 36.7, f2a03d 46.7, ea5f45 60, d13b86 76.7, a53bd9 100'
const CLOUD = 'ffffff ffffff'

const text = (ko: string, en: string): Text => ({ ko, en })

export const LAYERS: readonly Layer[] = [
  {
    id: 'none',
    name: text('없음', 'None'),
    group: 'weather',
    unit: 'none',
    low: 0,
    high: 1,
    colors: '000000',
    marks: [],
  },
  {
    id: 'temp',
    name: text('기온', 'Temperature'),
    source: 'temp',
    group: 'weather',
    unit: 'temp',
    low: -45,
    high: 50,
    colors: TEMP,
    marks: [-30, -8, 8, 24],
    flow: 'wind',
    note: text('땅에서 2m 높이의 기온.', 'Air temperature 2 m above ground.'),
  },
  {
    id: 'rain',
    name: text('비', 'Rain'),
    source: 'rain',
    group: 'weather',
    unit: 'rain',
    low: 0,
    high: 25,
    colors:
      '3b82f6 3ad0c5 95e081 d0df57 e0cb4d f1b743 f49e46 f2864c f16d52 ef5458 ea4d73 e1529e d957c9 d05bf3',
    marks: [2, 10, 18],
    fade: [0.08, 0.6],
    flow: 'wind',
    note: text('한 시간에 내리는 비와 눈의 양.', 'Rain and snow per hour.'),
  },
  {
    id: 'snow',
    name: text('눈', 'Snow'),
    source: 'snow',
    group: 'weather',
    unit: 'snow',
    low: 0,
    high: 6,
    colors:
      '8fb4e8 b5d1f5 cfe4ff e4f0ff f8fbff fdfaff faf4ff f8eeff f5e8ff f2e2ff efdcff ecd5ff e9cfff e6c8fd',
    marks: [0.5, 2],
    fade: [0.03, 0.4],
    flow: 'wind',
    note: text(
      '한 시간에 쌓이는 눈을 녹인 물의 양.',
      'Snowfall per hour, as melted water.',
    ),
  },
  {
    id: 'wind',
    name: text('바람', 'Wind'),
    source: 'wind',
    group: 'weather',
    unit: 'speed',
    low: 0,
    high: 150 / 3.6,
    colors: WIND,
    marks: [10, 30, 55, 90, 115].map((v) => v / 3.6),
    flow: 'wind',
    note: text(
      '땅에서 10m 높이의 바람. 흰 줄은 예보한 바람을 따라 흐릅니다.',
      '10 m wind speed; the streaks follow the forecast wind.',
    ),
  },
  {
    id: 'gust',
    name: text('돌풍', 'Gusts'),
    source: 'gust',
    group: 'weather',
    unit: 'speed',
    low: 0,
    high: 50,
    colors:
      '5a6fc4 0, 3f8fd6 8.3, 33b1c4 16.7, 3fbf8a 25, 9bcf4f 32.2, e3cf4a 40, f2a03d 50, ea5f45 63.9, d13b86 80.6, a53bd9 100',
    marks: [15, 45, 72, 115, 145].map((v) => v / 3.6),
    flow: 'wind',
    note: text(
      '앞뒤 예보 시각 사이에 가장 센 순간 바람.',
      'Strongest 10 m gust between forecast steps.',
    ),
  },
  {
    id: 'pressure',
    name: text('기압', 'Pressure'),
    source: 'pressure',
    group: 'weather',
    unit: 'pressure',
    low: 940,
    high: 1060,
    colors:
      '6b3fa0 0, 3667c9 33.3, 3aa6c9 50, 9fd8c7 60.8, e8d083 70.8, e58a4e 83.3, b8423f 100',
    marks: [980, 1000, 1025],
    contour: 4,
    note: text(
      '바다 높이로 맞춘 기압. 등압선은 4hPa마다.',
      'Mean sea-level pressure; isobars every 4 hPa.',
    ),
  },
  {
    id: 'humidity',
    name: text('습도', 'Humidity'),
    source: 'humidity',
    group: 'weather',
    unit: 'percent',
    low: 0,
    high: 100,
    colors: 'a2672f 0, d9b36b 30, 6fbfa6 60, 3a8fd1 80, 2a4fb0 100',
    marks: [30, 60, 80],
    note: text(
      '땅에서 2m 높이의 상대 습도(기온과 이슬점으로 계산).',
      'Relative humidity at 2 m (from temperature and dew point).',
    ),
  },
  {
    id: 'cloud',
    name: text('구름', 'Clouds'),
    source: 'cloud',
    group: 'weather',
    unit: 'percent',
    low: 0,
    high: 100,
    colors: CLOUD,
    marks: [30, 50, 75],
    fade: [30, 135],
    note: text(
      '하늘을 덮은 구름의 넓이. 높은 구름까지 모두 셈.',
      'Share of the sky covered by cloud, high cloud included.',
    ),
  },
  {
    id: 'photo',
    name: text('위성 사진', 'Satellite photo'),
    group: 'weather',
    unit: 'none',
    low: 0,
    high: 1,
    colors: '0d2a4a 0, 2f6a4a 45, b79a63 70, e9eef7 100',
    marks: [],
    note: text(
      'NASA가 어제 찍은 지구 전체 사진. 지금의 구름은 "지금" 탭의 위성 구름에서 봅니다. 검은 곳은 극지방의 밤.',
      'NASA’s photo of the whole planet, taken yesterday. For the clouds now, turn on Satellite clouds under Live. Black is polar night.',
    ),
  },
  {
    id: 'sea',
    name: text('바닷물 온도', 'Sea temperature'),
    source: 'sea',
    group: 'sea',
    unit: 'temp',
    low: -2,
    high: 32,
    colors:
      'e9e6ff 0, 7a6ff0 11.8, 3a6fe0 26.5, 2fa6d6 41.2, 45c3a5 55.9, b8df6a 67.6, f7c04b 79.4, f2803d 88.2, e0453f 94.1, a51f4f 100',
    marks: [2, 7, 12, 17, 25],
    note: text(
      '바다 겉면의 온도. NOAA가 위성·부표·배의 관측을 모은 하루치 분석이라 하루 이틀 늦습니다.',
      'Sea surface temperature — NOAA OISST daily analysis (satellite, buoys, ships), a day or two old.',
    ),
  },
  {
    id: 'seadiff',
    name: text('평년과의 바닷물 온도 차이', 'Sea temp vs normal'),
    source: 'seadiff',
    group: 'sea',
    unit: 'difference',
    low: -5,
    high: 5,
    colors:
      '1d3f9e 0, 3a72d1 20, 7fb2ea 35, d9e7f5 45, f4f4f4 50, f8dccb 55, f29f7a 65, d9453a 80, 8a1530 100',
    marks: [-3, -1.5, 0, 1.5, 3],
    note: text(
      '그 날짜의 1991~2020년 평균을 뺀 값(NOAA OISST). 붉으면 평년보다 따뜻하고, 바다의 폭염이 여기 보입니다.',
      'Sea surface temperature minus the 1991–2020 average for the date (NOAA OISST). Red is warmer than normal; marine heatwaves show up here.',
    ),
  },
  {
    id: 'wave',
    name: text('파도 높이', 'Wave height'),
    source: 'wave',
    group: 'sea',
    unit: 'wave',
    low: 0,
    high: 14,
    colors:
      '0d2350 0, 1f4f99 3.6, 2a7fc6 7.1, 33b3c4 14.3, 6fd29a 21.4, d8d95a 32.1, f29a3d 42.9, e2453f 57.1, b6328f 78.6, f0d8ff 100',
    marks: [1, 3, 6, 8, 11],
    note: text(
      '바람 파도와 너울을 더한 유의 파고(ECMWF).',
      'Significant wave height, wind sea and swell together (ECMWF).',
    ),
  },
  {
    id: 'swell',
    name: text('너울', 'Swell'),
    source: 'swell',
    group: 'sea',
    unit: 'wave',
    low: 0,
    high: 10,
    colors:
      '0d2350 0, 24508a 5, 2f8fb8 10, 45c3a5 20, d8d95a 30, f29a3d 45, e2453f 60, b6328f 100',
    marks: [0.5, 2, 4.5, 6],
    note: text(
      '먼 폭풍에서 밀려오는 긴 파도의 높이(NOAA GFS-Wave).',
      'Height of the primary swell, long waves from distant storms (NOAA GFS-Wave).',
    ),
  },
  {
    id: 'fog',
    name: text('안개와 시정', 'Fog & visibility'),
    source: 'fog',
    group: 'upper',
    unit: 'distance',
    low: 0,
    high: 20,
    colors:
      'ffffff/0.93 0, e9eef7/0.8 5, c9d6e8/0.53 15, 9fb6d6/0.27 30, 9fb6d6/0.13 50, 000000/0 100',
    marks: [1, 6, 10],
    note: text(
      '땅 가까이에서 가로로 보이는 거리(NOAA GFS). 흰 곳은 안개, 1km 안.',
      'Horizontal visibility near the ground (NOAA GFS). White is fog, under 1 km.',
    ),
  },
  {
    id: 'sunshine',
    name: text('햇빛', 'Sunshine'),
    source: 'sunshine',
    group: 'upper',
    unit: 'sun',
    low: 0,
    high: 1000,
    colors:
      '000000/0 0, 3a2f5a/0.33 2.5, 7a4a8f 10, d06a4a 25, f2a03d 45, f7d36b 65, fff3b0 85, ffffff 100',
    marks: [100, 250, 450, 650],
    note: text(
      '예보 시각 사이에 땅에 닿는 평균 햇빛. 태양광 발전과 빨래 마르기가 이것을 따릅니다. 밤에는 0.',
      'Mean solar radiation reaching the ground between steps: what solar panels and drying washing respond to. Zero at night.',
    ),
  },
  {
    id: 'depth',
    name: text('쌓인 눈', 'Snow depth'),
    source: 'depth',
    group: 'upper',
    unit: 'depth',
    low: 0,
    high: 3,
    colors:
      '000000/0 0, cfe7ff/0.2 0.2, cfe7ff/0.6 1, e9f3ff 3.3, ffffff 10, d7c9ff 26.7, a98cf0 50, 6f4fd0 100',
    marks: [0.3, 0.8, 1.5],
    note: text(
      '녹인 물의 양에서 어림한 쌓인 눈의 깊이. 빙하와 얼음 벌판은 깊은 눈으로 보입니다.',
      'Depth of lying snow, estimated from its water content. Glaciers and ice sheets show as deep snow.',
    ),
  },
  {
    id: 'lowcloud',
    name: text('낮은 구름', 'Low cloud'),
    source: 'lowcloud',
    group: 'upper',
    unit: 'percent',
    low: 0,
    high: 100,
    colors: 'ffffff/0 0, d9dee8/0.06 20, c3cad8/0.4 60, dde3ec/0.8 100',
    marks: [20, 60],
    note: text(
      '2km 아래의 구름(ECMWF). 잿빛 하늘과 이슬비, 산을 가리는 구름입니다.',
      'Cloud below about 2 km (ECMWF): grey skies, drizzle and the cloud that hides hills.',
    ),
  },
  {
    id: 'vapour',
    name: text('수증기', 'Water vapour'),
    source: 'vapour',
    group: 'upper',
    unit: 'vapour',
    low: 0,
    high: 70,
    colors:
      '2b1d0e 0, 6b4a26 7.1, a58a5a 17.1, 5fae8f 28.6, 2f8fb8 40, 3a5fd1 57.1, 8b49d6 78.6, e0e0ff 100',
    marks: [12, 28, 55],
    note: text(
      '머리 위 공기 기둥에 든 물(ECMWF). 길게 뻗은 띠가 큰비를 나릅니다.',
      'Water in the whole column of air above (ECMWF). Long plumes carry heavy rain.',
    ),
  },
  {
    id: 'wind100',
    name: text('100m 바람', 'Wind at 100 m'),
    source: 'wind100',
    group: 'upper',
    unit: 'speed',
    low: 0,
    high: 150 / 3.6,
    colors: WIND,
    marks: [10, 30, 55, 90, 115].map((v) => v / 3.6),
    flow: 'wind100',
    note: text(
      '땅에서 100m 높이의 바람(ECMWF), 풍력 발전기 높이. 사람이 느끼는 10m 바람보다 대개 셉니다.',
      'Wind speed 100 m above ground (ECMWF), close to wind-turbine height. Usually stronger than the 10 m wind people feel.',
    ),
  },
  {
    id: 'vortex',
    name: text('극 소용돌이(10hPa)', 'Polar vortex (10 hPa)'),
    source: 'vortex',
    group: 'upper',
    unit: 'speed',
    low: 0,
    high: 400 / 3.6,
    colors:
      '0b1530 0, 16306a 10, 2357a8 22.5, 2f8fb8 35, 45c3a5 50, d8d95a 62.5, f29a3d 75, e2453f 90, c23bd9 100',
    marks: [40, 140, 200, 300].map((v) => v / 3.6),
    flow: 'vortex',
    note: text(
      '31km 높이의 바람. 극지방을 도는 센 바람의 고리가 성층권의 극 소용돌이입니다.',
      'Wind speed at 10 hPa, about 31 km up: the ring of fast winds round the pole is the stratospheric polar vortex.',
    ),
  },
  {
    id: 'cape',
    name: text('대기 불안정', 'CAPE'),
    source: 'cape',
    group: 'upper',
    unit: 'energy',
    low: 0,
    high: 4000,
    colors:
      '000000/0 0, 2d5d8a/0.4 2.5, 3fb0a0 12.5, d6d45a 25, f29a3d 50, e2453f 75, c23bd9 100',
    marks: [500, 1000, 2000, 3000],
    note: text(
      '뇌우가 자랄 때 쓸 수 있는 힘(ECMWF).',
      'Energy thunderstorms could use (ECMWF).',
    ),
  },
  {
    id: 'jet',
    name: text('제트 기류', 'Jet stream'),
    source: 'jet',
    group: 'upper',
    unit: 'speed',
    low: 0,
    high: 100,
    colors:
      '000000/0 0, 24508a/0.33 25, 2f8fb8 41.7, 45c3a5 55.6, d8d95a 69.4, f29a3d 83.3, e2453f 100',
    marks: [90, 150, 200, 250, 300].map((v) => v / 3.6),
    flow: 'jet',
    note: text(
      '250hPa(10km쯤) 높이의 바람.',
      'Wind speed at 250 hPa (about 10 km).',
    ),
  },
  {
    id: 't850',
    name: text('850hPa 기온', '850 hPa temp'),
    source: 't850',
    group: 'upper',
    unit: 'temp',
    low: -40,
    high: 35,
    colors:
      'e9e6ff 0, 7a6ff0 20, 3a8fe6 37.3, 5ad0d6 53.3, 9ee07e 66.7, f7c04b 80, c4283b 100',
    marks: [-25, -12, 0, 10, 20],
    note: text(
      '850hPa(1.5km쯤) 높이의 기온. 공기 덩어리의 성질을 봅니다.',
      'Temperature at 850 hPa (about 1.5 km): air-mass character.',
    ),
  },
  {
    id: 'gh500',
    name: text('500hPa 높이', '500 hPa height'),
    source: 'gh500',
    group: 'upper',
    unit: 'decametre',
    low: 480,
    high: 600,
    colors:
      '5b3fa0 0, 3667c9 33.3, 3aa6c9 58.3, 9fd8a7 75, e8c063 87.5, d0603f 100',
    marks: [520, 550, 570],
    contour: 6,
    note: text(
      '기압이 500hPa인 높이. 기압골과 마루가 보입니다.',
      'Geopotential height of 500 hPa: ridges and troughs.',
    ),
  },
  {
    id: 'vort',
    name: text('500hPa 소용돌이도', '500 hPa vorticity'),
    source: 'vort',
    group: 'upper',
    unit: 'vorticity',
    low: -30,
    high: 30,
    colors:
      '2a4fb0 0, 3a8fd1/0.67 33.3, 000000/0 46.7, 000000/0 53.3, f29a3d/0.67 66.7, d13b5a 100',
    marks: [-10, -2, 10],
    note: text(
      '500hPa 공기가 도는 세기(ECMWF).',
      'Relative vorticity at 500 hPa (ECMWF).',
    ),
  },
  {
    id: 'freezing',
    name: text('0도 높이', 'Freezing level'),
    source: 'freezing',
    group: 'upper',
    unit: 'height',
    low: 0,
    high: 5000,
    colors:
      'e9e6ff 0, 9b8cff 10, 4f8fe0 20, 5ad0d6 40, 9ee07e 60, f7c04b 80, e06b3b 100',
    marks: [500, 2000, 3000, 4000],
    note: text('기온이 0도가 되는 높이.', 'Height of the 0 °C level.'),
  },
]

/** 색 막대의 한 점: 자리(0~1), 색, 불투명도 */
export interface Stop {
  at: number
  hex: string
  alpha: number
}
export function stopsOf({ colors }: Layer): Stop[] {
  const parts = colors.includes(',') ? colors.split(', ') : colors.split(' ')
  return parts.map((part, i) => {
    const [colour, at] = part.split(' ')
    const [hex, alpha = '1'] = colour.split('/')
    return {
      hex,
      alpha: Number(alpha),
      at: at ? Number(at) / 100 : i / Math.max(1, parts.length - 1),
    }
  })
}

export const layerById = (id: string): Layer =>
  LAYERS.find((layer) => layer.id === id) ?? LAYERS[0]

/** 위에 겹쳐 올리는 층 */
export const OVERLAYS = [
  'rain',
  'snow',
  'cloud',
  'fog',
  'depth',
  'lowcloud',
] as const

/** 한 번에 고르는 장면 */
export interface Scene {
  id: string
  name: Text
  note: Text
  layer: string
  overlay?: string
  live?: readonly Live[]
  /** 바람의 흐름을 어느 층에나 켬 */
  flow?: boolean
  /** 견본 띠의 색 */
  sample: string
}

export const SCENES: readonly Scene[] = [
  {
    id: 'everyday',
    name: text('평소', 'Everyday'),
    note: text('기온 위에 비', 'Temperature, with rain on top'),
    layer: 'temp',
    overlay: 'rain',
    sample: '#3aa0e6, #75dca1 50%, #f1a550',
  },
  {
    id: 'storm',
    name: text('폭풍 살피기', 'Storm watch'),
    note: text('특보와 비, 번개, 태풍', 'Warnings, rain, lightning, cyclones'),
    layer: 'rain',
    live: ['alerts', 'lightning', 'cyclones'],
    sample: '#6a3fa0, #3a63d0 50%, #e9dc78',
  },
  {
    id: 'windrain',
    name: text('비바람', 'Wind and rain'),
    note: text(
      '색은 비, 그 위로 흐르는 바람',
      'Rain in colour, with the wind flowing over it',
    ),
    layer: 'rain',
    flow: true,
    sample: '#24407c, #2f9fc4 40%, #8fdc6a 70%, #e8f6ef',
  },
  {
    id: 'gale',
    name: text('강풍 살피기', 'Gale watch'),
    note: text('돌풍과 바람의 흐름, 특보', 'Gusts, wind flow and warnings'),
    layer: 'gust',
    live: ['alerts'],
    flow: true,
    sample: '#3a4480, #5b8fd8 45%, #f2b04a 72%, #e2553f',
  },
  {
    id: 'thunder',
    name: text('뇌우 살피기', 'Thunder watch'),
    note: text(
      '비와 지금 치는 번개, 특보',
      'Rain, live lightning and warnings',
    ),
    layer: 'rain',
    live: ['lightning', 'alerts'],
    sample: '#1a1240, #5b3fb0 50%, #e9d878',
  },
  {
    id: 'wind',
    name: text('바람', 'Wind'),
    note: text('흐르는 바람과 태풍', 'Flowing wind and cyclones'),
    layer: 'wind',
    live: ['cyclones'],
    flow: true,
    sample: '#2f7fa8, #3fc0a0 55%, #c0dc62',
  },
  {
    id: 'winter',
    name: text('겨울', 'Winter'),
    note: text('기온 위에 눈', 'Temperature, with snowfall on top'),
    layer: 'temp',
    overlay: 'snow',
    sample: '#5b72d8, #a8c4f5 50%, #ffffff',
  },
  {
    id: 'blizzard',
    name: text('눈보라', 'Blizzard'),
    note: text('눈과 바람의 흐름, 특보', 'Snowfall, wind flow and warnings'),
    layer: 'snow',
    live: ['alerts'],
    flow: true,
    sample: '#5a6a98, #c9d6ee 55%, #ffffff',
  },
  {
    id: 'fog',
    name: text('안개와 서리', 'Fog and frost'),
    note: text(
      '기온과 안개, 아침 운전에',
      'Temperature with fog, for the morning drive',
    ),
    layer: 'temp',
    overlay: 'fog',
    sample: '#4a5f8a, #9fb0c8 50%, #e0e4ea',
  },
  {
    id: 'beach',
    name: text('바닷가 가는 날', 'Beach day'),
    note: text('햇빛 위에 낮은 구름', 'Sunshine, with low cloud on top'),
    layer: 'sunshine',
    overlay: 'lowcloud',
    sample: '#d06a4a, #f2a03d 50%, #fff3b0',
  },
  {
    id: 'sea',
    name: text('바다에서', 'At sea'),
    note: text('파도 높이와 태풍', 'Wave height and cyclones'),
    layer: 'wave',
    live: ['cyclones'],
    sample: '#123a78, #2f7fd0 50%, #6fd29a',
  },
  {
    id: 'surf',
    name: text('파도타기', 'Surf'),
    note: text('파도 높이와 바람의 흐름', 'Wave height with wind flow'),
    layer: 'wave',
    flow: true,
    sample: '#0d3a78, #2f9fd0 50%, #e6f6ff',
  },
  {
    id: 'warmsea',
    name: text('따뜻한 바다', 'Warm seas'),
    note: text('바닷물 온도와 태풍', 'Sea temperature and cyclones'),
    layer: 'sea',
    live: ['cyclones'],
    sample: '#2f5fc0, #45c3a5 40%, #f2a03d 75%, #e0553f',
  },
  {
    id: 'night',
    name: text('밤하늘', 'Night sky'),
    note: text('구름과 오로라, 위성', 'Cloud, aurora and satellites'),
    layer: 'cloud',
    live: ['aurora', 'satellites'],
    sample: '#0a1a2c, #1f6a4a 55%, #2eea78',
  },
  {
    id: 'living',
    name: text('살아 있는 지구', 'Living planet'),
    note: text(
      '우주에서 본 구름과 산불, 지진',
      'Clouds from space, fires, earthquakes',
    ),
    layer: 'photo',
    live: ['clouds', 'fires', 'quakes'],
    sample: '#1b4a6e, #4a7a4a 50%, #f0844a',
  },
  {
    id: 'globe',
    name: text('지구만', 'Just the globe'),
    note: text('모두 끔', 'Everything off'),
    layer: 'none',
    sample: '#0b1830, #1c3560 60%, #234272',
  },
]

/** 켜고 끄는 '지금' 자료 */
export const LIVE = [
  'alerts',
  'planes',
  'cyclones',
  'lightning',
  'radar',
  'clouds',
  'aurora',
  'fires',
  'quakes',
  'satellites',
  'cams',
] as const
export type Live = (typeof LIVE)[number]
