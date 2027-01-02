// 몇 분마다 새로 오는 자료의 모양: 비행기, 기상 특보, 웹캠. 파일은 scripts/weather/now.ts와 중계 서버(relay/)가 줍니다.

import { type } from 'arktype'
import type { LatLon } from '@/shared/lib'
import type { Text } from './text'

const DEG = Math.PI / 180
const EARTH_M = 6_371_000
const text = (ko: string, en: string): Text => ({ ko, en })

// ── 비행기 ──

/** 거르는 여덟 갈래. 차례는 수집기(KINDS)와 같음 */
export const PLANE_KINDS = [
  { name: text('경비행기', 'Light aircraft'), size: 0.62 },
  { name: text('헬리콥터', 'Helicopters'), size: 0.72 },
  { name: text('프로펠러 여객기', 'Propeller airliners'), size: 0.86 },
  { name: text('소형 제트기', 'Small jets'), size: 0.76 },
  { name: text('여객기', 'Airliners'), size: 1 },
  { name: text('대형 여객기', 'Wide-bodies'), size: 1.28 },
  { name: text('엔진 넷 대형기', 'Four-engine heavies'), size: 1.5 },
  { name: text('군용 제트기', 'Military jets'), size: 0.8 },
] as const

export interface Plane extends LatLon {
  hex: string
  call: string
  /** 기종 부호(B738). 모르면 빈 글 */
  type: string
  reg: string
  kind: number
  army: boolean
  /** 높이(m), 속도(m/s), 향한 쪽(도), 오르내림(m/s) */
  height: number
  speed: number
  track: number
  climb: number
  /** 자리를 들은 시각(밀리초) */
  heard: number
}

const planesSchema = type({
  at: 'number',
  types: 'string[]',
  rows: 'unknown[]',
})
const planeRow = type([
  'string',
  'string',
  'number',
  'number',
  'number',
  'number',
  'number',
  'number',
  'number',
  'number',
  'number',
  'number',
  'string',
])
export function parsePlanes(value: unknown) {
  const data = planesSchema(value)
  if (data instanceof type.errors) throw new Error('비행기 자료의 모양이 다름')
  const list = data.rows.flatMap((item): Plane[] => {
    const row = planeRow(item)
    if (row instanceof type.errors) return []
    const [hex, call, lat, lon, height, speed, track, climb] = row
    return [
      {
        hex,
        call,
        lat,
        lon,
        height,
        speed,
        track,
        climb,
        type: data.types.at(row[8]) ?? '',
        kind: Math.max(0, Math.min(PLANE_KINDS.length - 1, row[9])),
        army: row[10] === 1,
        heard: (data.at - row[11]) * 1000,
        reg: row[12],
      },
    ]
  })
  return { at: data.at * 1000, list }
}

/** 마지막으로 들은 자리에서 그대로 날았다고 보고 옮김. 30분까지만 */
export function planeAt(plane: Plane, time: number): LatLon {
  const seconds = Math.max(0, Math.min(1800, (time - plane.heard) / 1000))
  const way = (plane.speed * seconds) / EARTH_M
  const [lat, lon, track] = [plane.lat, plane.lon, plane.track].map(
    (degree) => degree * DEG,
  )
  const to = Math.asin(
    Math.sin(lat) * Math.cos(way) +
      Math.cos(lat) * Math.sin(way) * Math.cos(track),
  )
  const turn = Math.atan2(
    Math.sin(track) * Math.sin(way) * Math.cos(lat),
    Math.cos(way) - Math.sin(lat) * Math.sin(to),
  )
  return { lat: to / DEG, lon: (((lon + turn) / DEG + 540) % 360) - 180 }
}

/** 그 높이의 바깥 온도 어림: 땅의 기온에서 11km 위의 영하 56도까지 고르게 내려가고, 그 위는 그대로 */
export const airAt = (height: number, ground: number) =>
  ground + (-56 - ground) * (Math.min(11_000, Math.max(0, height)) / 11_000)

/** 편명·항공사·기종·등록 부호로 거름 */
export const wanted = (
  plane: Plane,
  kinds: readonly number[],
  query: string,
) => {
  if (kinds.length && !kinds.includes(plane.kind)) return false
  const asked = query.trim().toUpperCase().replaceAll(/[\s-]/g, '')
  return (
    !asked ||
    plane.call.startsWith(asked) ||
    plane.type.startsWith(asked) ||
    plane.reg.replaceAll('-', '').startsWith(asked)
  )
}

const airport = {
  'iata_code?': 'string',
  'municipality?': 'string',
  'name?': 'string',
  latitude: 'number',
  longitude: 'number',
  'country_iso_name?': 'string',
} as const
const routeSchema = type({
  response: {
    flightroute: {
      'airline?': type({ name: 'string' }).or('null'),
      origin: airport,
      destination: airport,
    },
  },
})
export interface Airport extends LatLon {
  code: string
  city: string
}
export interface Route {
  airline?: string
  from: Airport
  to: Airport
}
export function parseRoute(value: unknown): Route | null {
  const data = routeSchema(value)
  if (data instanceof type.errors) return null
  const { airline, origin, destination } = data.response.flightroute
  const place = (one: typeof origin): Airport => ({
    lat: one.latitude,
    lon: one.longitude,
    code: one.iata_code ?? '',
    city: one.municipality ?? one.name ?? '',
  })
  return {
    airline: airline?.name,
    from: place(origin),
    to: place(destination),
  }
}

// ── 기상 특보 ──

/** 나라마다 다른 이름을 무엇에 대한 특보인지로 묶음. 앞의 것부터 맞춰 봄 */
const HAZARDS: [RegExp, Text][] = [
  [/avalanch|lawin|valang|aval[uú]/i, text('눈사태', 'Avalanche')],
  [/torna|tromb/i, text('토네이도', 'Tornado')],
  [/tropical|hurricane|typhoon|cyclon/i, text('태풍', 'Tropical cyclone')],
  [/surge|coastal|costero|costi|tsunami|beach|rip cur/i, text('해안', 'Coast')],
  [
    /marine|small craft|(?<!cold ?|heat ?)wave|\bseas\b|\bmar[ií]|surf|swell|vagues|hazardous sea|\bmer\b/i,
    text('풍랑', 'Waves'),
  ],
  [
    /thunder|torment|orage|gewitter|lightning|storms? |temporal|nevihte|convec/i,
    text('뇌우', 'Thunderstorm'),
  ],
  [/blizzard|snow|nieve|neige|schnee|neve|winter|nev[ae]/i, text('눈', 'Snow')],
  [
    /\bice|\bicing|\bicy|freez|glat|gl[ae]t|hielo|verglas|slip/i,
    text('빙판', 'Ice'),
  ],
  [/flood|inund|hochwasser|crue|poplav|\briver/i, text('홍수', 'Flood')],
  [
    /(?<!ter|t)rain|lluvia|pluie|regen|precip|piogg|chuva|shower/i,
    text('비', 'Rain'),
  ],
  [/fog|niebla|nebel|brouillard|mist|visib|nevoeiro/i, text('안개', 'Fog')],
  [/wind|viento|vent\b|gale|gust|storm|vento|vjet/i, text('강풍', 'Wind')],
  [
    /\bheat|calor|altas temp|canicule|hitze|high temp|\bhot\b/i,
    text('더위', 'Heat'),
  ],
  [
    /cold|frost|low temp|fr[ií]o|froid|bajas temp|chill|k[äa]lte|helad/i,
    text('추위', 'Cold'),
  ],
  [/fire|incend|waldbrand|feux/i, text('산불', 'Wildfire')],
  [/\bdry|dryair|drought|sequ/i, text('건조', 'Dry air')],
  [/dust|\bsand|haze|smoke|calima|air quality/i, text('먼지', 'Dust')],
]
export const LEVELS = [
  { name: text('노랑', 'Yellow'), colour: '#ffd84a' },
  { name: text('주황', 'Orange'), colour: '#ff9a3c' },
  { name: text('빨강', 'Red'), colour: '#ff4d4d' },
] as const

export interface Alert {
  level: number
  /** 기관이 붙인 이름 그대로 */
  event: string
  hazard: Text
  note: string
  place: string
  from: number
  /** 풀릴 때를 알리지 않은 특보는 0 */
  until: number
  /** 낸 나라(ISO 두 글자) */
  country: string
  /** 바깥 고리들. 경도·위도가 번갈아 듦 */
  rings: readonly (readonly number[])[]
}
const alertsSchema = type({
  at: 'number',
  shapes: 'number[][][]',
  rows: 'unknown[]',
})
const alertRow = type([
  'number',
  'number',
  'string',
  'string',
  'string',
  'number',
  'number',
  'string',
])
export const hazardOf = (event: string, note = ''): Text =>
  (HAZARDS.find(([words]) => words.test(event)) ??
    HAZARDS.find(([words]) => words.test(note)))?.[1] ??
  text('그 밖의 위험', 'Other hazard')

export function parseAlerts(value: unknown) {
  const data = alertsSchema(value)
  if (data instanceof type.errors) throw new Error('특보 자료의 모양이 다름')
  const list = data.rows.flatMap((item): Alert[] => {
    const row = alertRow(item)
    if (row instanceof type.errors) return []
    const [shape, level, event, note, place, from, until, by] = row
    const rings = data.shapes.at(shape)
    return rings
      ? [
          {
            level: Math.max(1, Math.min(3, level)),
            event,
            hazard: hazardOf(event, note),
            note,
            place,
            from: from * 1000,
            until: until * 1000,
            country: by.slice(0, 2).toUpperCase(),
            rings,
          },
        ]
      : []
  })
  return { at: data.at * 1000, list }
}

/** 점이 고리 안에 있는지(선을 가로지른 횟수) */
function within(ring: readonly number[], { lat, lon }: LatLon) {
  let inside = false
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [x, y, u, v] = [ring[i], ring[i + 1], ring[j], ring[j + 1]]
    if (y > lat !== v > lat && lon < ((u - x) * (lat - y)) / (v - y) + x)
      inside = !inside
  }
  return inside
}
/** 그 자리에 걸린 특보. 센 것부터 */
export const alertsAt = (list: readonly Alert[], place: LatLon) =>
  list
    .filter((alert) => alert.rings.some((ring) => within(ring, place)))
    .sort((a, b) => b.level - a.level)

// ── 웹캠 ──

const camSchema = type({
  webcamId: 'number',
  title: 'string',
  status: 'string',
  location: { latitude: 'number', longitude: 'number' },
  'images?': { 'current?': { 'preview?': 'string' } },
  'urls?': { 'detail?': 'string' },
  'lastUpdatedOn?': 'string',
})
export interface Cam extends LatLon {
  id: number
  title: string
}
export interface CamView extends Cam {
  image?: string
  link?: string
  taken?: number
}
export function parseCam(value: unknown): CamView | undefined {
  const cam = camSchema(value)
  if (cam instanceof type.errors || cam.status !== 'active') return undefined
  // 남의 글이 주소 칸에 들 수 있어 https만 씀
  const safe = (url?: string) => (url?.startsWith('https://') ? url : undefined)
  const taken = Date.parse(cam.lastUpdatedOn ?? '')
  return {
    id: cam.webcamId,
    title: cam.title,
    lat: cam.location.latitude,
    lon: cam.location.longitude,
    image: safe(cam.images?.current?.preview),
    link: safe(cam.urls?.detail),
    taken: Number.isFinite(taken) ? taken : undefined,
  }
}
export function parseCams(value: unknown): Cam[] {
  const data = type({ webcams: 'unknown[]' })(value)
  return data instanceof type.errors
    ? []
    : data.webcams.flatMap((item) => parseCam(item) ?? [])
}

// ── 번개와 비 레이더 ──

export interface Spark extends LatLon {
  /** 0~1. 잦을수록 큼 */
  strength: number
}
/** 투명한 그림에서 칠해진 칸을 번개의 자리로 */
export function readSparks(
  pixels: Uint8ClampedArray,
  width: number,
  box: { west: number; north: number; step: number },
): Spark[] {
  const found: Spark[] = []
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] < 60) continue
    const at = (i - 3) / 4
    found.push({
      lat: box.north - (Math.floor(at / width) + 0.5) * box.step,
      lon: box.west + ((at % width) + 0.5) * box.step,
      // 색 막대가 노랑에서 빨강으로 가므로 초록이 줄수록 잦은 곳
      strength: 1 - pixels[i - 2] / 255,
    })
  }
  return found
}

const radarSchema = type({
  host: 'string',
  radar: { past: type({ time: 'number', path: 'string' }).array() },
})
export interface RadarFrame {
  time: number
  /** 뒤에 /크기/z/x/y/… 를 붙여 씀 */
  root: string
}
/** 지난 한 시간(10분마다 한 장). 오래된 것부터 */
export function parseRadar(value: unknown): RadarFrame[] {
  const data = radarSchema(value)
  if (data instanceof type.errors || !data.host.startsWith('https://'))
    throw new Error('레이더 자료의 모양이 다름')
  return data.radar.past.slice(-7).map(({ time, path }) => ({
    time: time * 1000,
    root: `${data.host}${path}`,
  }))
}
