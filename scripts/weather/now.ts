/**
 * 날씨 모드의 몇 분 묵은 자료를 모읍니다: node scripts/weather/now.ts <planes|alerts> <출력 폴더>
 * 비행기(OpenSky)는 15분마다, 기상 특보(세계기상기구·일본 기상청)는 한 시간마다 GitHub 작업(.github/workflows/live.yml)이 돌려
 * 릴리스 `live-data`에 올리고, 중계 서버(relay/)가 그 파일을 방문자에게 넘깁니다. 열쇠가 필요 없는 공개 자료만 씁니다.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

const [, , what, out = '.'] = process.argv
const HEADERS = { 'User-Agent': 'TerraNova static site build' }
const get = async (url: string) => {
  const response = await fetch(url, {
    headers: HEADERS,
    signal: AbortSignal.timeout(240_000),
  })
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  return response
}
const at = (value: unknown, ...path: (string | number)[]): unknown =>
  path.reduce<unknown>(
    (now, key) =>
      typeof now === 'object' && now !== null
        ? Reflect.get(now, key)
        : undefined,
    value,
  )
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
const number = (value: unknown) => (typeof value === 'number' ? value : null)

// ── 비행기 ──

/** 화면이 거르는 여덟 갈래. 차례는 model/planes.ts와 같음 */
const KINDS = {
  light: 0,
  heli: 1,
  prop: 2,
  small: 3,
  airliner: 4,
  wide: 5,
  jumbo: 6,
  fast: 7,
} as const
/** 기종 부호(ICAO)로 갈래를 정함 */
const BY_TYPE: [RegExp, keyof typeof KINDS][] = [
  [
    /^(A12[4-9]|A225|A34\d|A38\d|B74\w|BLCF|C5M?|IL76|IL96|B52|K35\w|DC8\w|E3\w\w|C135|C17|A400)$/,
    'jumbo',
  ],
  [/^(A30\w|A31\d|A33\d|A35\w|B76\w|B77\w|B78\w|DC10|MD11|L101)$/, 'wide'],
  [
    /^(A19N|A2[01]N|A31[89]|A32\d|B37\w|B38M|B39M|B3XM|B46\d|B70\w|B72\w|B73\w|B75\w|BCS\d|C919|CRJ\w|DC9\w|E1[3479]\w|E29\w|E75\w|E7W|F100|F70|MD8\w|MD90|RJ\w\w|SU95|T154|T204|AJ27|A148|A158)$/,
    'airliner',
  ],
  [
    /^(AT[47]\w|DH8\w|D328|E120|F50|JS\w\w|SB20|SF34|SW4|B190|C130|C30J|AN\w\w|L410|SH\w\w|CN35|C295|D228|MA60|F27|P3|G222|C2)$/,
    'prop',
  ],
  [
    /^(C25\w|C5[0-9]\w|C6[58]\w|C7[05]\w|CL[36]\w|CL35|E35L|E5[05]P|E54\w|F2TH|F900|FA\w\w|G1[05]0|G280|GL[5-7]T|GLEX|GLF\w|GALX|H25\w|HA4T|HDJT|LJ\w\w|PC24|PRM1|SF50|BE40|ASTR|WW24|EA50|GA\dC)$/,
    'small',
  ],
  [
    /^(F1[4-8]\w?|F22|F35\w?|F4|F5|EUFI|RFAL|GRIF|HAWK|T38|T6|T7|A10|A4|AV8B|MIR\w|SU\d\d|MG\d\d|TOR|M346|L39|L159|B1|B2)$/,
    'fast',
  ],
  [
    /^(A109|A119|A139|A149|A169|A189|ALO\w|AS\d\w|B06\w?|B105|B212|B412|B407|B427|B429|B430|B47\w|B505|BK17|CH47|EC\d\w|EN\d\d|EXPL|G2CA|GAZL|H1|H46|H47|H53\w?|H60|H64|H500|LYNX|MI\w\w?|NH90|PUMA|R22|R44|R66|S61|S76|S92|TIGR|UH1\w?|V22)$/,
    'heli',
  ],
]
/** 갈래를 모르면 방송한 등급(OpenSky category)과 편명으로 어림 */
const byCategory = (category: number, call: string): keyof typeof KINDS =>
  category === 8
    ? 'heli'
    : category === 7
      ? 'fast'
      : category === 6
        ? 'wide'
        : category === 4 || category === 5 || /^[A-Z]{3}\d/.test(call)
          ? 'airliner'
          : category === 3
            ? 'small'
            : 'light'

/** 비행기 등록부(tar1090-db): 부호 → 기종과 군용 여부. 커서 하루 한 번만 받음 */
async function registry(folder: string) {
  const file = join(folder, 'aircraft.csv.gz')
  const body = existsSync(file)
    ? readFileSync(file)
    : Buffer.from(
        await (
          await get(
            'https://raw.githubusercontent.com/wiedehopf/tar1090-db/csv/aircraft.csv.gz',
          )
        ).arrayBuffer(),
      )
  if (!existsSync(file)) {
    mkdirSync(folder, { recursive: true })
    writeFileSync(file, body)
  }
  const found = new Map<string, { type: string; reg: string; army: boolean }>()
  for (const line of gunzipSync(body).toString('utf8').split('\n')) {
    const [hex, reg, type, flags] = line.split(';')
    if (hex)
      found.set(hex.toLowerCase(), { type, reg, army: flags?.[0] === '1' })
  }
  return found
}

async function planes() {
  const known = await registry(process.env.REGISTRY ?? join(out, 'registry'))
  const data: unknown = await (
    await get('https://opensky-network.org/api/states/all?extended=1')
  ).json()
  const now = number(at(data, 'time')) ?? Date.now() / 1000
  const types: string[] = []
  const rows = list(at(data, 'states')).flatMap((state) => {
    const lat = number(at(state, 6))
    const lon = number(at(state, 5))
    const heard = number(at(state, 3)) ?? 0
    // 땅에 있거나 2분 넘게 소식이 끊긴 것은 뺌
    if (lat === null || lon === null || at(state, 8) || now - heard > 120)
      return []
    const hex = text(at(state, 0))
    const call = text(at(state, 1))
    const plane = known.get(hex)
    const type = plane?.type ?? ''
    const kind =
      BY_TYPE.find(([shape]) => shape.test(type))?.[1] ??
      (type ? 'light' : byCategory(number(at(state, 17)) ?? 0, call))
    let index = types.indexOf(type)
    if (index < 0) index = types.push(type) - 1
    return [
      [
        hex,
        call,
        Number(lat.toFixed(3)),
        Number(lon.toFixed(3)),
        Math.round(number(at(state, 13)) ?? number(at(state, 7)) ?? 0),
        Math.round(number(at(state, 9)) ?? 0),
        Math.round(number(at(state, 10)) ?? 0),
        Number((number(at(state, 11)) ?? 0).toFixed(1)),
        index,
        KINDS[kind],
        plane?.army ? 1 : 0,
        Math.round(now - heard),
        plane?.reg ?? '',
      ],
    ]
  })
  if (rows.length < 500) throw new Error(`비행기가 너무 적음: ${rows.length}`)
  return { at: now, types, rows }
}

// ── 기상 특보 ──

type Ring = [number, number][]

/** 점 사이를 이은 선에서 벗어난 만큼만 점을 남김(Douglas-Peucker) */
function simplify(ring: Ring, slack: number): Ring {
  const keep = new Uint8Array(ring.length)
  keep[0] = keep[ring.length - 1] = 1
  const jobs: [number, number][] = [[0, ring.length - 1]]
  for (let job = jobs.pop(); job; job = jobs.pop()) {
    const [from, to] = job
    const [ax, ay] = ring[from]
    const dx = ring[to][0] - ax
    const dy = ring[to][1] - ay
    const length = Math.hypot(dx, dy)
    let far = 0
    let spot = -1
    for (let i = from + 1; i < to; i++) {
      const [x, y] = ring[i]
      // 닫힌 고리는 처음과 끝이 같은 점이라 거리로 잼
      const gap = length
        ? Math.abs(dy * (x - ax) - dx * (y - ay)) / length
        : Math.hypot(x - ax, y - ay)
      if (gap > far) [far, spot] = [gap, i]
    }
    if (far <= slack || spot < 0) continue
    keep[spot] = 1
    jobs.push([from, spot], [spot, to])
  }
  return ring.filter((_, i) => keep[i])
}
const area = (ring: Ring) =>
  Math.abs(
    ring.reduce((sum, [x, y], i) => {
      const [u, v] = ring[(i + 1) % ring.length]
      return sum + x * v - u * y
    }, 0) / 2,
  )

/** 여러 모양의 도형에서 바깥 고리만 꺼내 줄임 */
function rings(shape: unknown): Ring[] {
  const kind = at(shape, 'type')
  const inside = list(at(shape, 'coordinates'))
  const polygons =
    kind === 'Polygon'
      ? [inside]
      : kind === 'MultiPolygon'
        ? inside.map(list)
        : []
  if (kind === 'GeometryCollection')
    return list(at(shape, 'geometries')).flatMap(rings)
  const all = polygons
    .map((polygon) =>
      simplify(
        list(polygon[0]).flatMap((point): Ring => {
          const lon = number(at(point, 0))
          const lat = number(at(point, 1))
          return lon === null || lat === null ? [] : [[lon, lat]]
        }),
        0.025,
      ).map(([lon, lat]): [number, number] => [
        Number(lon.toFixed(2)),
        Number(lat.toFixed(2)),
      ]),
    )
    .filter((ring) => ring.length > 3)
    .sort((a, b) => area(b) - area(a))
  // 작은 섬은 가장 큰 덩이만으로 모자랄 때만
  return all.filter((ring, i) => i === 0 || area(ring) > 0.01).slice(0, 40)
}

interface Alert {
  /** 1 노랑, 2 주황, 3 빨강 */
  level: number
  event: string
  note: string
  place: string
  from: number
  /** 풀릴 때를 알리지 않은 특보는 0 */
  until: number
  by: string
  rings: Ring[]
}

const SECOND = 1000
const seconds = (value: unknown) => {
  const time = Date.parse(text(value))
  return Number.isFinite(time) ? Math.round(time / SECOND) : null
}

/** 세계기상기구가 나라마다의 기상청에서 모은 특보 */
async function world(now: number): Promise<Alert[]> {
  const data: unknown = await (
    await get(
      'https://severeweather.wmo.int/f/wfs?request=GetFeature&version=1.1.0&typeName=local_postgis:postgis_geojsons&outputFormat=json',
    )
  ).json()
  return list(at(data, 'features')).flatMap((feature) => {
    const info = at(feature, 'properties')
    const path = text(at(info, 'capurl'))
    // 특보가 없는 나라의 테두리도 함께 오므로 원문 주소가 있는 것만
    if (!path.includes('/')) return []
    const from =
      seconds(at(info, 'onset')) ?? seconds(at(info, 'effective')) ?? now
    const until = seconds(at(info, 'expires')) ?? from + 86_400
    if (until < now || from > now + 86_400) return []
    const shape = rings(at(feature, 'geometry'))
    if (!shape.length) return []
    const severity = number(at(info, 's')) ?? 1
    return [
      {
        level: severity >= 4 ? 3 : severity === 3 ? 2 : 1,
        event: text(at(info, 'event')),
        note: (text(at(info, 'description')) || text(at(info, 'headline')))
          .replaceAll(/\s+/g, ' ')
          .slice(0, 700),
        place: text(at(info, 'areadesc')).slice(0, 160),
        from,
        until,
        by: path.split('/')[0],
        rings: shape,
      },
    ]
  })
}

/** 일본 기상청의 특보 부호 → 영어 이름 */
const JAPAN: Record<string, string> = {
  '02': 'Blizzard warning',
  '03': 'Heavy rain warning',
  '04': 'Flood warning',
  '05': 'Storm warning',
  '06': 'Heavy snow warning',
  '07': 'High wave warning',
  '08': 'Storm surge warning',
  '10': 'Heavy rain advisory',
  '12': 'Heavy snow advisory',
  '13': 'Gale and snow advisory',
  '14': 'Thunderstorm advisory',
  '15': 'Gale advisory',
  '16': 'High wave advisory',
  '17': 'Snow melting advisory',
  '18': 'Flood advisory',
  '19': 'Storm surge advisory',
  '20': 'Dense fog advisory',
  '21': 'Dry air advisory',
  '22': 'Avalanche advisory',
  '23': 'Low temperature advisory',
  '24': 'Frost advisory',
  '25': 'Icing advisory',
  '26': 'Snow accretion advisory',
  '32': 'Blizzard emergency warning',
  '33': 'Heavy rain emergency warning',
  '35': 'Storm emergency warning',
  '36': 'Heavy snow emergency warning',
  '37': 'High wave emergency warning',
  '38': 'Storm surge emergency warning',
}
async function japan(): Promise<Alert[]> {
  const root = 'https://www.jma.go.jp/bosai'
  const [offices, shapes]: unknown[] = await Promise.all(
    [
      `${root}/warning/data/r8/map.json`,
      `${root}/common/const/geojson/class10s.json`,
    ].map(async (url) => (await get(url)).json()),
  )
  const zones = new Map(
    list(at(shapes, 'features')).map((feature) => [
      text(at(feature, 'properties', 'code')),
      feature,
    ]),
  )
  // 기관마다 여러 번 내므로 구역마다 가장 새것만
  const newest = new Map<string, { at: number; kinds: unknown[] }>()
  for (const office of list(offices)) {
    const told = seconds(at(office, 'reportDatetime')) ?? 0
    for (const item of list(at(office, 'warning', 'class10Items'))) {
      const code = text(at(item, 'areaCode'))
      if ((newest.get(code)?.at ?? 0) < told)
        newest.set(code, { at: told, kinds: list(at(item, 'kinds')) })
    }
  }
  return [...newest].flatMap(([code, { at: told, kinds }]) => {
    const zone = zones.get(code)
    const shape = zone ? rings(at(zone, 'geometry')) : []
    if (!shape.length) return []
    return kinds.flatMap((kind) => {
      const number_ = text(at(kind, 'code'))
      const event = Object.hasOwn(JAPAN, number_) ? JAPAN[number_] : undefined
      if (!event || text(at(kind, 'status')) === '解除') return []
      return [
        {
          level: number_ >= '30' ? 3 : number_ < '10' ? 2 : 1,
          event,
          note: '',
          place: text(at(zone, 'properties', 'enName')),
          from: told,
          until: 0,
          by: 'jp-jma',
          rings: shape,
        },
      ]
    })
  })
}

/** 기상청의 시·도 이름 → 통계청 번호의 앞 두 자리 */
const PROVINCES: [RegExp, string[]][] = [
  [/^서울/, ['11']],
  [/^부산/, ['21']],
  [/^대구/, ['22']],
  [/^인천/, ['23']],
  [/^전남광주/, ['24', '36']],
  [/^광주/, ['24']],
  [/^대전/, ['25']],
  [/^울산/, ['26']],
  [/^세종/, ['29']],
  [/^경기/, ['31']],
  [/^강원/, ['32']],
  [/^(충청북도|충북)/, ['33']],
  [/^(충청남도|충남)/, ['34']],
  [/^(전라북도|전북)/, ['35']],
  [/^(전라남도|전남)/, ['36']],
  [/^(경상북도|경북)/, ['37']],
  [/^(경상남도|경남)/, ['38']],
  [/^제주/, ['39']],
]
const KOREAN: Record<string, string> = {
  강풍: 'Strong wind',
  호우: 'Heavy rain',
  대설: 'Heavy snow',
  한파: 'Cold wave',
  폭염: 'Heat wave',
  건조: 'Dry air',
  태풍: 'Typhoon',
  황사: 'Yellow dust',
  폭풍해일: 'Storm surge',
  지진해일: 'Tsunami',
}
/** 괄호 밖의 쉼표에서만 나눔 */
function parts(line: string) {
  const found = ['']
  let depth = 0
  for (const letter of line) {
    if (letter === '(') depth++
    if (letter === ')') depth--
    if (letter === ',' && depth === 0) found.push('')
    else found[found.length - 1] += letter
  }
  return found.map((part) => part.trim()).filter(Boolean)
}

/** 우리나라 기상청: "o 대설주의보 : 충청남도(서천, 보령도서), …"의 글을 시·군 구역으로 */
async function korea(): Promise<Alert[]> {
  const answer: unknown = await (
    await fetch('https://terranova-relay.ryushin01.workers.dev/korea', {
      // 중계 서버는 우리 사이트의 요청만 받음
      headers: { ...HEADERS, origin: 'https://ryushin01.github.io' },
      signal: AbortSignal.timeout(60_000),
    })
  ).json()
  const item = at(answer, 'response', 'body', 'items', 'item', 0)
  const told = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)$/.exec(
    String(at(item, 'tmFc')),
  )
  if (!told) throw new Error('기상청 특보의 모양이 다름')
  const [, year, month, day, hour, minute] = told
  const from =
    Date.parse(`${year}-${month}-${day}T${hour}:${minute}:00+09:00`) / SECOND
  const areas: unknown = JSON.parse(
    readFileSync(join(import.meta.dirname, 'korea-areas.json'), 'utf8'),
  )
  const towns = list(areas).map((town) => ({
    province: text(at(town, 0)),
    name: text(at(town, 1)),
    // 평창군은 '평창산지', 군산시는 '군산어청도'처럼 적히므로 앞 이름으로 맞춤
    stem: text(at(town, 1)).replace(/(?<=..)[시군구].*$/, ''),
    shape: rings({
      type: 'MultiPolygon',
      coordinates: list(at(town, 2)).map((ring) => [ring]),
    }),
  }))
  return text(at(item, 't6'))
    .split(/\r?\n/)
    .flatMap((line): Alert[] => {
      const [, name, strength, rest] =
        /^o\s*(\S+?)(주의보|경보)\s*:\s*(.+)$/.exec(line.trim()) ?? []
      // 바다(풍랑)는 세계 자료에 구역이 모두 들어 있음
      if (!name || !Object.hasOwn(KOREAN, name)) return []
      const chosen = new Set<(typeof towns)[number]>()
      for (const part of parts(rest)) {
        const codes = PROVINCES.find(([word]) => word.test(part))?.[1]
        if (!codes) {
          if (part.startsWith('울릉'))
            for (const town of towns) if (town.stem === '울릉') chosen.add(town)
          continue
        }
        const all = towns.filter((town) => codes.includes(town.province))
        const inside = /\((.*)\)$/.exec(part)?.[1]
        const pieces = inside ? parts(inside) : []
        const without = pieces.filter((piece) => /제외$/.test(piece))
        const named = (piece: string) =>
          all.filter(
            (town) => town.stem.length > 1 && piece.startsWith(town.stem),
          )
        const some = pieces
          .filter((piece) => !without.includes(piece))
          .flatMap(named)
        const left = new Set(without.flatMap(named))
        for (const town of some.length ? some : all)
          if (!left.has(town)) chosen.add(town)
      }
      if (!chosen.size) return []
      const shape = [...chosen].flatMap((town) => town.shape)
      return [
        {
          level: strength === '경보' ? 2 : 1,
          event: `${KOREAN[name]} ${strength === '경보' ? 'warning' : 'advisory'}`,
          note: line.trim().replace(/^o\s*/, '').slice(0, 700),
          place: [...chosen]
            .map((town) => town.name)
            .join(', ')
            .slice(0, 160),
          from,
          until: 0,
          by: 'kr-kma',
          rings: shape,
        },
      ]
    })
}

async function alerts() {
  const now = Math.round(Date.now() / SECOND)
  const results = await Promise.allSettled([world(now), japan(), korea()])
  for (const result of results)
    if (result.status === 'rejected')
      console.warn(`::warning::특보를 받지 못함: ${String(result.reason)}`)
  const ours = results[2].status === 'fulfilled'
  const found = results
    .flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
    // 기상청에서 바로 받았으면 세계 자료의 우리 땅 특보(일부뿐)는 빼고 바다만 둠
    .filter(
      ({ by, event }) =>
        !ours ||
        !by.startsWith('kr-kma-') ||
        (/wave|surge|tsunami/i.test(event) && !/cold|heat/i.test(event)),
    )
  if (!found.length) throw new Error('받은 특보가 없음')
  // 여러 특보가 같은 구역을 쓰므로 모양은 한 번만 담음
  const shapes: Ring[][] = []
  const index = new Map<string, number>()
  const rows = found
    .sort((a, b) => a.level - b.level)
    .map((alert) => {
      const key = JSON.stringify(alert.rings)
      let spot = index.get(key)
      if (spot === undefined) {
        spot = shapes.push(alert.rings) - 1
        index.set(key, spot)
      }
      const { level, event, note, place, from, until, by } = alert
      return [spot, level, event, note, place, from, until, by]
    })
  return {
    at: now,
    shapes: shapes.map((all) => all.map((ring) => ring.flat())),
    rows,
  }
}

mkdirSync(out, { recursive: true })
if (what !== 'planes' && what !== 'alerts')
  throw new Error('planes나 alerts를 골라 주세요')
const result = await (what === 'planes' ? planes() : alerts())
const body = JSON.stringify(result)
writeFileSync(join(out, `${what}.json`), body)
console.log(
  `${what}: ${result.rows.length}건, ${Math.round(body.length / 1024)}KB`,
)
