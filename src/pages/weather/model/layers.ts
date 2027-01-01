// 지구본에 입히는 날씨 층의 목록: 이름, 자료 묶음, 단위, 색 막대.
// 색 막대의 범위와 색은 참고한 화면에서 잰 값입니다(docs/WEATHER-REFERENCE.md).

import type { Text } from './text'

/** 흐르는 줄을 그릴 바람·해류 자료 */
export type Flow = 'wind' | 'wind100' | 'jet' | 'current'
export type LayerGroup = 'main' | 'weather' | 'sea' | 'upper'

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
  | 'second'
  | 'none'

const TEMP =
  'f0edff c7beff 9c8dff 6e7bed 4a7ae1 3b9ee6 56cad8 75dca1 c6e376 f1be58 f38143 dc463b ac173a 5d0a29'
const WIND =
  '5871c5 3d95d3 37b6b0 65c671 b2cf4d e6c647 f1a23d ee7d41 e85c4b dc4b69 d13b86 c23ba1 b33bbd a43ad7'
const CLOUD = 'ffffff ffffff'

const text = (ko: string, en: string): Text => ({ ko, en })

export const LAYERS: readonly Layer[] = [
  {
    id: 'none',
    name: text('없음', 'None'),
    group: 'main',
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
    group: 'main',
    unit: 'temp',
    low: -45,
    high: 50,
    colors: TEMP,
    marks: [-30, -8, 8, 24],
    flow: 'wind',
    note: text('땅에서 2m 높이의 기온', 'Air temperature 2 m above ground'),
  },
  {
    id: 'rain',
    name: text('비', 'Rain'),
    source: 'rain',
    group: 'main',
    unit: 'rain',
    low: 0,
    high: 25,
    colors:
      '3b82f6 3ad0c5 95e081 d0df57 e0cb4d f1b743 f49e46 f2864c f16d52 ef5458 ea4d73 e1529e d957c9 d05bf3',
    marks: [2, 10, 18],
    fade: [0.08, 0.6],
    flow: 'wind',
    note: text('한 시간에 내리는 비와 눈의 양', 'Rain and snow per hour'),
  },
  {
    id: 'snow',
    name: text('눈', 'Snow'),
    source: 'snow',
    group: 'main',
    unit: 'snow',
    low: 0,
    high: 6,
    colors:
      '8fb4e8 b5d1f5 cfe4ff e4f0ff f8fbff fdfaff faf4ff f8eeff f5e8ff f2e2ff efdcff ecd5ff e9cfff e6c8fd',
    marks: [0.5, 2],
    fade: [0.03, 0.4],
    flow: 'wind',
    note: text(
      '한 시간에 쌓이는 눈을 녹인 물의 양',
      'Snowfall per hour, as melted water',
    ),
  },
  {
    id: 'wind',
    name: text('바람', 'Wind'),
    source: 'wind',
    group: 'main',
    unit: 'speed',
    low: 0,
    high: 150 / 3.6,
    colors: WIND,
    marks: [10, 30, 55, 90, 115].map((v) => v / 3.6),
    flow: 'wind',
    note: text(
      '땅에서 10m 높이, 10분 평균 바람',
      'Mean wind 10 m above ground',
    ),
  },
  {
    id: 'gust',
    name: text('돌풍', 'Gusts'),
    source: 'gust',
    group: 'main',
    unit: 'speed',
    low: 0,
    high: 50,
    colors:
      '5870c5 408dd5 34adc6 3dbc95 89cc5a d5cf4b ecb142 f08e3f eb6a43 e2535a d64376 c83b96 b63bb7 a43ad7',
    marks: [15, 45, 72, 115, 145].map((v) => v / 3.6),
    flow: 'wind',
    note: text(
      '그 시간대에 가장 센 순간 바람',
      'Strongest gust in each period',
    ),
  },
  {
    id: 'pressure',
    name: text('기압', 'Pressure'),
    source: 'pressure',
    group: 'main',
    unit: 'pressure',
    low: 940,
    high: 1060,
    colors:
      '6a3fa0 5e48aa 5252b3 465bbd 3a64c6 377ac9 3998c9 5db7c8 a3d7c3 dcd18e e6af6a e2854d cd6446 b7423f',
    marks: [980, 1000, 1025],
    contour: 4,
    note: text(
      '바다 높이로 맞춘 기압, 선은 4hPa마다',
      'Sea-level pressure, lines every 4 hPa',
    ),
  },
  {
    id: 'humidity',
    name: text('습도', 'Humidity'),
    source: 'humidity',
    group: 'main',
    unit: 'percent',
    low: 0,
    high: 100,
    colors:
      'a2682f b07b3f bf8e4e cda25e d6b36c bbb67c 9fb98b 85bc9a 6bbba9 57a9ba 4297c9 3681c9 3068bd 2a4faf',
    marks: [30, 60, 80],
    flow: 'wind',
    note: text(
      '땅에서 2m 높이의 상대 습도',
      'Relative humidity 2 m above ground',
    ),
  },
  {
    id: 'cloud',
    name: text('구름', 'Clouds'),
    source: 'cloud',
    group: 'main',
    unit: 'percent',
    low: 0,
    high: 100,
    colors: CLOUD,
    marks: [30, 50, 75],
    fade: [30, 135],
    flow: 'wind',
    note: text('하늘을 덮은 구름의 넓이', 'Share of the sky covered by cloud'),
  },
  {
    id: 'photo',
    name: text('위성 사진', 'Satellite photo'),
    group: 'main',
    unit: 'none',
    low: 0,
    high: 1,
    colors: '000000',
    marks: [],
    note: text(
      '미국 항공우주국의 어제 낮 사진. 검은 곳은 극지방의 밤',
      'NASA’s daytime picture from yesterday. Black is polar night',
    ),
  },
  {
    id: 'sunshine',
    name: text('햇빛', 'Sunshine'),
    source: 'sunshine',
    group: 'weather',
    unit: 'sun',
    low: 0,
    high: 1000,
    colors: '241a3a 5a2f63 a5476a e0735a f5ae55 fbe38a fffbe0',
    marks: [200, 500, 800],
    note: text('땅에 닿는 햇빛의 세기', 'Sunlight reaching the ground'),
  },
  {
    id: 'depth',
    name: text('쌓인 눈', 'Snow depth'),
    source: 'depth',
    group: 'weather',
    unit: 'depth',
    low: 0,
    high: 2,
    colors: '7fa8e0 b8d5f7 e9f3ff ffffff e9d9ff c8a8f5',
    marks: [0.3, 1, 1.6],
    fade: [0.01, 0.06],
    note: text('땅에 쌓여 있는 눈의 어림 깊이', 'Estimated snow on the ground'),
  },
  {
    id: 'lowcloud',
    name: text('낮은 구름', 'Low cloud'),
    source: 'lowcloud',
    group: 'weather',
    unit: 'percent',
    low: 0,
    high: 100,
    colors: CLOUD,
    marks: [30, 50, 75],
    fade: [25, 110],
    note: text(
      '땅에서 2km 안의 구름. 아침 안개를 어림할 때',
      'Cloud below about 2 km, a hint of morning fog',
    ),
  },
  {
    id: 'vapour',
    name: text('수증기', 'Water vapour'),
    source: 'vapour',
    group: 'weather',
    unit: 'vapour',
    low: 0,
    high: 70,
    colors: '3a2a1c 7b5a34 c9a86a d9e0b0 7ccbb4 2f9dc4 2b63b8 3a2f8f',
    marks: [15, 35, 55],
    flow: 'wind',
    note: text('머리 위 공기 기둥의 물', 'Water in the air column above'),
  },
  {
    id: 'wind100',
    name: text('100m 바람', 'Wind at 100 m'),
    source: 'wind100',
    group: 'weather',
    unit: 'speed',
    low: 0,
    high: 150 / 3.6,
    colors: WIND,
    marks: [10, 30, 55, 90, 115].map((v) => v / 3.6),
    flow: 'wind100',
    note: text('풍력 발전기 높이의 바람', 'Wind at turbine height'),
  },
  {
    id: 'wave',
    name: text('파도 높이', 'Wave height'),
    source: 'wave',
    group: 'sea',
    unit: 'wave',
    low: 0,
    high: 12,
    colors:
      '20407a 2f6fb5 35a5c4 4fd0a5 b9dc62 f2c14b f0843f dc4752 b43a92 8a3ad0',
    marks: [2, 5, 8],
    note: text('큰 파도 셋 가운데 하나의 평균', 'Average of the highest third'),
  },
  {
    id: 'period',
    name: text('파도 주기', 'Wave period'),
    source: 'period',
    group: 'sea',
    unit: 'second',
    low: 2,
    high: 20,
    colors: '2a3f7e 3274b8 38a9bd 62c98d c6d45a f0b24a e8744a c94478',
    marks: [6, 10, 15],
    note: text('파도가 한 번 지나가는 시간', 'Time between waves'),
  },
  {
    id: 'sea',
    name: text('바닷물 온도', 'Sea temperature'),
    source: 'sea',
    group: 'sea',
    unit: 'temp',
    low: -2,
    high: 34,
    colors: '4b3fa0 3b6bd0 38a0dc 49cfc4 8fdc84 e3db62 f5a94b ea6140 b72645',
    marks: [5, 15, 25],
    note: text('바다 겉면의 온도', 'Surface water temperature'),
  },
  {
    id: 'current',
    name: text('해류', 'Ocean currents'),
    source: 'current',
    group: 'sea',
    unit: 'speed',
    low: 0,
    high: 2,
    colors: '16305e 1f5f96 2b97b0 55c99a c4dd66 f5b04a ea6444',
    marks: [0.3, 0.8, 1.4],
    flow: 'current',
    note: text('겉면 바닷물의 흐름', 'Surface flow of the sea'),
  },
  {
    id: 'cape',
    name: text('대기 불안정', 'Storm energy'),
    source: 'cape',
    group: 'upper',
    unit: 'energy',
    low: 0,
    high: 4000,
    colors: '2d5a8a 3aa0a8 8fd06a f0d04f f2923f e04b50 b83a9c',
    marks: [500, 1500, 3000],
    fade: [30, 250],
    note: text(
      '뇌우가 자랄 수 있는 힘(CAPE)',
      'Energy thunderstorms can use (CAPE)',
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
    colors: '1b2547 2c4f8e 3a8fc0 53c7b0 b5dc66 f4c04c ef7b43 d1447e 9a3ad0',
    marks: [100, 200, 300].map((v) => v / 3.6),
    flow: 'jet',
    note: text(
      '비행기 높이(250hPa)의 바람',
      'Wind at cruising height (250 hPa)',
    ),
  },
  {
    id: 't850',
    name: text('1.5km 기온', '850 hPa temperature'),
    source: 't850',
    group: 'upper',
    unit: 'temp',
    low: -40,
    high: 32,
    colors: TEMP,
    marks: [-25, -5, 15],
    note: text('공기 덩어리의 성질을 보는 높이', 'Shows the kind of air mass'),
  },
  {
    id: 'gh500',
    name: text('5.5km 높이', '500 hPa height'),
    source: 'gh500',
    group: 'upper',
    unit: 'decametre',
    low: 480,
    high: 600,
    colors: '5b3fa8 3f63c4 389bcb 6ccdb0 cfdc74 f2b152 e46a45 b23048',
    marks: [510, 540, 570],
    contour: 6,
    note: text(
      '기압 골과 마루. 선은 60m마다',
      'Ridges and troughs, lines every 60 m',
    ),
  },
  {
    id: 'vort',
    name: text('소용돌이도', '500 hPa vorticity'),
    source: 'vort',
    group: 'upper',
    unit: 'vorticity',
    low: -30,
    high: 30,
    colors: '2f6fd0 5f9be0 22304f 22304f e8a552 e2553f',
    marks: [-15, 0, 15],
    note: text(
      '5.5km 높이 공기의 도는 세기',
      'Spin of the air at about 5.5 km',
    ),
  },
  {
    id: 'freezing',
    name: text('0도 높이', 'Freezing level'),
    source: 'freezing',
    group: 'upper',
    unit: 'height',
    low: 0,
    high: 5500,
    colors: 'e8f0ff 9fc4f5 5a94e0 49b9b4 9cd277 f1c552 ea7a45',
    marks: [1000, 2500, 4000],
    note: text(
      '이 높이 위로는 얼어붙음',
      'Above this height the air is below zero',
    ),
  },
  {
    id: 'vortex',
    name: text('극 소용돌이', 'Polar vortex (10 hPa)'),
    source: 'vortex',
    group: 'upper',
    unit: 'decametre',
    low: 2750,
    high: 3200,
    colors: '6b3fb0 4a55c8 3a86d8 4cc0c4 a6d987 f0cf66 ee8a4a',
    marks: [2850, 2975, 3100],
    contour: 25,
    note: text('30km 높이 겨울 소용돌이', 'The winter vortex about 30 km up'),
  },
]

export const layerById = (id: string): Layer =>
  LAYERS.find((layer) => layer.id === id) ?? LAYERS[0]

/** 위에 겹쳐 올리는 층 */
export const OVERLAYS = ['rain', 'snow', 'cloud', 'depth', 'lowcloud'] as const

/** 한 번에 고르는 장면 */
export interface Scene {
  id: string
  name: Text
  note: Text
  layer: string
  overlay?: string
  live?: readonly string[]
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
    sample: '#3b9ee6, #75dca1, #f1a550',
  },
  {
    id: 'storm',
    name: text('폭풍 살피기', 'Storm watch'),
    note: text('비와 태풍', 'Rain and cyclones'),
    layer: 'rain',
    live: ['cyclones'],
    sample: '#5f3fb0, #3f63c8, #e9dc78',
  },
  {
    id: 'windrain',
    name: text('비바람', 'Wind and rain'),
    note: text(
      '비 위로 흐르는 바람',
      'Rain in colour, with the wind flowing over it',
    ),
    layer: 'rain',
    sample: '#24407c, #2f9fc4, #8fdc6a, #e8f0e0',
  },
  {
    id: 'gale',
    name: text('강풍 살피기', 'Gale watch'),
    note: text('돌풍과 바람의 흐름', 'Gusts and wind flow'),
    layer: 'gust',
    sample: '#3a4480, #5b8fd8, #f2b04a, #e2553f',
  },
  {
    id: 'winter',
    name: text('겨울', 'Winter'),
    note: text('기온 위에 눈', 'Temperature, with snowfall on top'),
    layer: 'temp',
    overlay: 'snow',
    sample: '#5b72d8, #a8c4f5, #ffffff',
  },
  {
    id: 'blizzard',
    name: text('눈보라', 'Blizzard'),
    note: text('눈과 바람의 흐름', 'Snowfall and wind flow'),
    layer: 'snow',
    sample: '#8494b8, #c9d6ee, #ffffff',
  },
  {
    id: 'fog',
    name: text('안개와 서리', 'Fog and frost'),
    note: text(
      '기온과 낮은 구름, 아침 운전에',
      'Temperature with low cloud, for the morning drive',
    ),
    layer: 'temp',
    overlay: 'lowcloud',
    sample: '#4a5f8a, #9fb0c8, #e0e4ea',
  },
  {
    id: 'beach',
    name: text('바닷가 가는 날', 'Beach day'),
    note: text('햇빛 위에 낮은 구름', 'Sunshine, with low cloud on top'),
    layer: 'sunshine',
    overlay: 'lowcloud',
    sample: '#e0735a, #f5ae55, #fbe38a',
  },
  {
    id: 'sea',
    name: text('바다', 'At sea'),
    note: text('파도 높이와 태풍', 'Wave height and cyclones'),
    layer: 'wave',
    live: ['cyclones'],
    sample: '#20407a, #35a5c4, #b9dc62',
  },
  {
    id: 'surf',
    name: text('파도타기', 'Surf'),
    note: text('파도 주기', 'Wave period'),
    layer: 'period',
    sample: '#3274b8, #62c98d, #f0b24a',
  },
  {
    id: 'warmsea',
    name: text('따뜻한 바다', 'Warm seas'),
    note: text('바닷물 온도와 태풍', 'Sea temperature and cyclones'),
    layer: 'sea',
    live: ['cyclones'],
    sample: '#38a0dc, #8fdc84, #ea6140',
  },
  {
    id: 'night',
    name: text('밤하늘', 'Night sky'),
    note: text('구름과 오로라, 위성', 'Cloud, aurora and satellites'),
    layer: 'cloud',
    live: ['aurora', 'satellites'],
    sample: '#101a3c, #2f8f7a, #7de0a8',
  },
  {
    id: 'living',
    name: text('살아 있는 지구', 'Living planet'),
    note: text(
      '우주에서 본 구름과 산불, 지진',
      'Clouds from space, fires, earthquakes',
    ),
    layer: 'photo',
    live: ['fires', 'quakes'],
    sample: '#1b4a6e, #7a9a5a, #f0844a',
  },
  {
    id: 'globe',
    name: text('지구만', 'Just the globe'),
    note: text('모두 끔', 'Everything off'),
    layer: 'none',
    sample: '#0b1830, #16305e, #3b5f9a',
  },
]

/** 오늘의 지구에서 켜고 끄는 살아 있는 자료 */
export const LIVE = [
  'cyclones',
  'quakes',
  'fires',
  'aurora',
  'satellites',
] as const
export type Live = (typeof LIVE)[number]
