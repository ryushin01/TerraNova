/**
 * 날씨 모드의 '지금' 자료를 받아 씁니다: node scripts/weather/live.ts <출력 폴더>
 * 관측소·모델 비교·태풍·지진·산불·오로라·위성 궤도·위성 사진을 저마다 받아, 하나가 막혀도 나머지는 씁니다.
 * Pages 배포가 예보(forecast.py)와 함께 하루 두 번 돌리며, 방문자 브라우저는 이 파일만 읽습니다.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

const OUT = process.argv[2] ?? 'public/weather/data'
const PLACES = 'public/weather/places.json'
const HEADERS = { 'User-Agent': 'TerraNova static site build' }

/** 연결이 잠깐 끊기면(GitHub 서버에서 Open-Meteo가 가끔 그럼) 쉬었다 두 번 더 */
async function get(url: string, left = 2): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, {
      headers: HEADERS,
      signal: AbortSignal.timeout(180_000),
    })
  } catch (error) {
    if (!left) throw error
    await new Promise((resolve) => setTimeout(resolve, 15_000))
    return get(url, left - 1)
  }
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  return response
}
const json = async (url: string): Promise<unknown> => (await get(url)).json()
const save = (name: string, value: unknown) =>
  writeFileSync(
    join(OUT, name),
    typeof value === 'string' || value instanceof Uint8Array
      ? value
      : JSON.stringify(value),
  )

/** 모르는 모양의 값에서 길을 따라 들어감 */
const at = (value: unknown, ...path: (string | number)[]): unknown =>
  path.reduce<unknown>(
    (now, key) =>
      typeof now === 'object' && now !== null
        ? Reflect.get(now, key)
        : undefined,
    value,
  )
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const number = (value: unknown) =>
  value === null || value === '' || value === undefined ? null : Number(value)
const round = (value: number | null, digits = 1) =>
  value === null || !Number.isFinite(value)
    ? null
    : Number(value.toFixed(digits))

/** 공항 관측(METAR): [부호, 위도, 경도, 시각(초), 기온, 풍향, 풍속(m/s), 기압, 시정(km)] */
async function stations() {
  const packed = await (
    await get('https://aviationweather.gov/data/cache/metars.cache.csv.gz')
  ).arrayBuffer()
  const lines = gunzipSync(Buffer.from(packed)).toString('utf8').split('\n')
  const head = lines.findIndex((line) => line.startsWith('raw_text'))
  const names = lines[head].split(',')
  const column = (name: string) => names.indexOf(name)
  const rows = new Map<string, unknown[]>()
  for (const line of lines.slice(head + 1)) {
    // 맨 앞의 원문만 따옴표로 묶이고 쉼표가 들 수 있음
    const body = line.startsWith('"')
      ? ['', ...line.slice(line.indexOf('",') + 2).split(',')]
      : line.split(',')
    const pick = (name: string) => number(body[column(name)])
    const temperature = pick('temp_c')
    const lat = pick('latitude')
    const lon = pick('longitude')
    const id = body[column('station_id')]
    if (!id || temperature === null || lat === null || lon === null) continue
    const inches = pick('altim_in_hg')
    const visibility = body[column('visibility_statute_mi')]
    rows.set(id, [
      id,
      round(lat, 2),
      round(lon, 2),
      Math.round(Date.parse(body[column('observation_time')]) / 1000),
      round(temperature),
      pick('wind_dir_degrees'),
      round((pick('wind_speed_kt') ?? 0) * 0.514444),
      inches === null ? null : Math.round(inches * 33.8639),
      visibility ? round(Number.parseFloat(visibility) * 1.609344) : null,
    ])
  }
  if (rows.size < 1000) throw new Error(`관측소가 ${rows.size}곳뿐`)
  save('stations.json', [...rows.values()])
  return rows.size
}

const MODELS = ['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless'] as const

/** 자료를 따로 받아 두는 도시: 큰 곳, 우리나라, 수도 */
const bigCities = (places: unknown) =>
  list(at(places, 'cities')).filter(
    (city, i) => i < 330 || at(city, 2) === 'KR' || at(city, 7) === 1,
  )

/** 큰 도시마다 세 모델의 이레 예보(3시간 간격): 기온과 강수 */
async function models() {
  const places: unknown = JSON.parse(readFileSync(PLACES, 'utf8'))
  const wanted = bigCities(places)
  const result: Record<string, unknown> = {}
  let times: unknown[] = []
  for (let i = 0; i < wanted.length; i += 50) {
    const part = wanted.slice(i, i + 50)
    const answer = list(
      await json(
        'https://api.open-meteo.com/v1/forecast?' +
          new URLSearchParams({
            latitude: part.map((city) => at(city, 3)).join(),
            longitude: part.map((city) => at(city, 4)).join(),
            hourly: 'temperature_2m,precipitation',
            models: MODELS.join(),
            forecast_days: '7',
            temporal_resolution: 'hourly_3',
          }).toString(),
      ),
    )
    part.forEach((city, k) => {
      const hourly = at(answer[k], 'hourly')
      times = list(at(hourly, 'time'))
      result[`${at(city, 3)},${at(city, 4)}`] = MODELS.map((model) => [
        list(at(hourly, `temperature_2m_${model}`)).map((v) =>
          round(number(v)),
        ),
        list(at(hourly, `precipitation_${model}`)).map((v) => round(number(v))),
      ])
    })
    // 무료 이용 규칙(1분 600번)을 넉넉히 지킴
    await new Promise((resolve) => setTimeout(resolve, 6000))
  }
  save('models.json', { times, cities: result })
  return wanted.length
}

/** 같은 도시들의 지난 45일 최고·최저: 평년과 견주는 그래프의 흰 줄 */
async function recent() {
  const places: unknown = JSON.parse(readFileSync(PLACES, 'utf8'))
  const wanted = bigCities(places)
  const result: Record<string, unknown> = {}
  let first: unknown
  for (let i = 0; i < wanted.length; i += 50) {
    const part = wanted.slice(i, i + 50)
    const answer = list(
      await json(
        'https://api.open-meteo.com/v1/forecast?' +
          new URLSearchParams({
            latitude: part.map((city) => at(city, 3)).join(),
            longitude: part.map((city) => at(city, 4)).join(),
            daily: 'temperature_2m_max,temperature_2m_min',
            timezone: 'auto',
            past_days: '45',
            forecast_days: '1',
          }).toString(),
      ),
    )
    part.forEach((city, k) => {
      const daily = at(answer[k], 'daily')
      first ??= at(daily, 'time', 0)
      result[`${at(city, 3)},${at(city, 4)}`] = ['max', 'min'].map((side) =>
        // 오늘은 아직 끝나지 않아 뺌
        list(at(daily, `temperature_2m_${side}`))
          .slice(0, 45)
          .map((v) => round(number(v))),
      )
    })
    await new Promise((resolve) => setTimeout(resolve, 6000))
  }
  save('recent.json', { first, cities: result })
  return wanted.length
}

/** 지난 7일의 규모 2.5 넘는 지진: [위도, 경도, 규모, 깊이(km), 시각(초), 곳] */
async function quakes() {
  const feed = await json(
    'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson',
  )
  const rows = list(at(feed, 'features')).map((item) => [
    at(item, 'geometry', 'coordinates', 1),
    at(item, 'geometry', 'coordinates', 0),
    at(item, 'properties', 'mag'),
    at(item, 'geometry', 'coordinates', 2),
    Math.round(Number(at(item, 'properties', 'time')) / 1000),
    at(item, 'properties', 'place'),
  ])
  save('quakes.json', rows)
  return rows.length
}

/** 태풍이 지나온 길과 예보된 길: [[위도, 경도]…]. 선 조각의 번호가 클수록 먼저 지난 곳 */
async function track(url: unknown) {
  if (typeof url !== 'string' || !url.startsWith('https://www.gdacs.org/'))
    return []
  const shape = await json(url)
  const parts = list(at(shape, 'features'))
    .map((item) => ({
      turn: /^Line_Line_(\d+)$/.exec(String(at(item, 'properties', 'Class'))),
      points: list(at(item, 'geometry', 'coordinates')),
    }))
    .filter((item) => item.turn)
    .sort((a, b) => Number(b.turn?.[1]) - Number(a.turn?.[1]))
  return parts
    .flatMap(({ points }, i) => (i ? points.slice(1) : points))
    .map((point) => [at(point, 1), at(point, 0)])
}

/** 태풍(GDACS, 경로는 JTWC·NHC): 지난 나흘 안에 움직인 것만 */
async function cyclones() {
  const feed = await json(
    'https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP',
  )
  const since = Date.now() - 4 * 86_400_000
  const found = list(at(feed, 'features')).filter(
    (item) =>
      at(item, 'properties', 'eventtype') === 'TC' &&
      Date.parse(`${at(item, 'properties', 'todate')}Z`) > since,
  )
  const rows = []
  for (const item of found)
    rows.push([
      at(item, 'geometry', 'coordinates', 1),
      at(item, 'geometry', 'coordinates', 0),
      at(item, 'properties', 'eventname') ?? at(item, 'properties', 'name'),
      at(item, 'properties', 'alertlevel'),
      round(number(at(item, 'properties', 'severitydata', 'severity')), 0),
      Math.round(Date.parse(`${at(item, 'properties', 'todate')}Z`) / 1000),
      // 길을 받지 못해도 자리는 보임
      await track(at(item, 'properties', 'url', 'geometry')).catch(() => []),
    ])
  save('cyclones.json', rows)
  return rows.length
}

/** 지난 24시간의 산불(FIRMS VIIRS): 0.25도 칸마다 가장 센 것만 [위도, 경도, 세기(MW)] */
async function fires() {
  const text = await (
    await get(
      'https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_Global_24h.csv',
    )
  ).text()
  const [head, ...lines] = text.trim().split('\n')
  const power = head.split(',').indexOf('frp')
  const cells = new Map<string, [number, number, number]>()
  for (const line of lines) {
    const row = line.split(',')
    const [lat, lon, heat] = [row[0], row[1], row[power]].map(Number)
    if (heat < 8) continue
    const key = `${Math.round(lat * 4)},${Math.round(lon * 4)}`
    const now = cells.get(key)
    if (!now || now[2] < heat)
      cells.set(key, [
        Number(lat.toFixed(2)),
        Number(lon.toFixed(2)),
        Math.round(heat),
      ])
  }
  const rows = [...cells.values()].sort((a, b) => b[2] - a[2]).slice(0, 4000)
  save('fires.json', rows)
  return rows.length
}

/** 오로라 확률(NOAA OVATION): 경도 1도·위도 1도, 첫 줄이 북위 90도·경도 −180도 */
async function aurora() {
  const feed = await json(
    'https://services.swpc.noaa.gov/json/ovation_aurora_latest.json',
  )
  const grid = new Uint8Array(360 * 181)
  for (const row of list(at(feed, 'coordinates'))) {
    const lon = Number(at(row, 0))
    const lat = Number(at(row, 1))
    grid[(90 - lat) * 360 + ((lon + 180) % 360)] = Number(at(row, 2))
  }
  save('aurora.u8', grid)
  return Math.max(...grid)
}

/** 밝은 위성과 우주 정거장의 궤도(CelesTrak): 이름과 궤도 요소 */
async function satellites() {
  const names = ['stations', 'visual']
  const rows = new Map<number, unknown[]>()
  for (const name of names) {
    const feed = list(
      await json(
        `https://celestrak.org/NORAD/elements/gp.php?GROUP=${name}&FORMAT=json`,
      ),
    )
    for (const item of feed) {
      const id = Number(at(item, 'NORAD_CAT_ID'))
      const title = String(at(item, 'OBJECT_NAME'))
      // 정거장 묶음에는 붙어 있는 모듈과 우주선, 부스러기까지 들어 있어 본체 둘만
      if (
        rows.has(id) ||
        (name === 'stations' && !/^(ISS \(ZARYA|CSS \(TIANHE)/.test(title))
      )
        continue
      rows.set(id, [
        at(item, 'OBJECT_NAME'),
        at(item, 'EPOCH'),
        at(item, 'MEAN_MOTION'),
        at(item, 'ECCENTRICITY'),
        at(item, 'INCLINATION'),
        at(item, 'RA_OF_ASC_NODE'),
        at(item, 'ARG_OF_PERICENTER'),
        at(item, 'MEAN_ANOMALY'),
        at(item, 'BSTAR'),
      ])
    }
  }
  save('satellites.json', [...rows.values()])
  return rows.size
}

/** 스타링크: 모두 같은 꼴의 궤도라 이름 번호와 요소만 짧게 */
async function starlink() {
  const feed = list(
    await json(
      'https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=json',
    ),
  )
  const rows = feed.map((item) => [
    at(item, 'OBJECT_NAME'),
    at(item, 'EPOCH'),
    round(number(at(item, 'MEAN_MOTION')), 6),
    round(number(at(item, 'ECCENTRICITY')), 6),
    round(number(at(item, 'INCLINATION')), 3),
    round(number(at(item, 'RA_OF_ASC_NODE')), 3),
    round(number(at(item, 'ARG_OF_PERICENTER')), 3),
    round(number(at(item, 'MEAN_ANOMALY')), 3),
    0,
  ])
  if (rows.length < 1000) throw new Error(`스타링크가 ${rows.length}기뿐`)
  save('starlink.json', rows)
  return rows.length
}

/** 경계가 올라간 미국 화산(USGS): [위도, 경도, 이름, 색 단계, 알린 시각(초)] */
async function volcanoes() {
  const root = 'https://volcanoes.usgs.gov/hans-public/api/volcano'
  const [alerts, all] = await Promise.all([
    json(`${root}/getElevatedVolcanoes`),
    json(`${root}/getUSVolcanoes`),
  ])
  const where = new Map(
    list(all).map((item) => [String(at(item, 'vnum')), item] as const),
  )
  const rows = list(alerts).flatMap((item) => {
    const place = where.get(String(at(item, 'vnum')))
    const lat = number(at(place, 'latitude'))
    const lon = number(at(place, 'longitude'))
    return lat === null || lon === null
      ? []
      : [
          [
            lat,
            lon,
            at(item, 'volcano_name'),
            at(item, 'color_code'),
            at(item, 'sent_unixtime'),
          ],
        ]
  })
  save('volcanoes.json', rows)
  return rows.length
}

/** 어제의 지구 사진(NASA GIBS, VIIRS) */
async function photo() {
  const day = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)
  const picture = await (
    await get(
      'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?' +
        new URLSearchParams({
          SERVICE: 'WMS',
          REQUEST: 'GetMap',
          VERSION: '1.1.1',
          LAYERS: 'VIIRS_NOAA21_CorrectedReflectance_TrueColor',
          STYLES: '',
          SRS: 'EPSG:4326',
          BBOX: '-180,-90,180,90',
          WIDTH: '4096',
          HEIGHT: '2048',
          FORMAT: 'image/jpeg',
          TIME: day,
        }).toString(),
    )
  ).arrayBuffer()
  save('photo.jpg', new Uint8Array(picture))
  save('photo.json', { day })
  return Math.round(picture.byteLength / 1024)
}

mkdirSync(OUT, { recursive: true })
const jobs = {
  stations,
  quakes,
  cyclones,
  fires,
  aurora,
  satellites,
  photo,
  volcanoes,
  starlink,
  models,
  recent,
}
const only = process.argv[3]?.split(',')
for (const [name, job] of Object.entries(jobs)) {
  if (only && !only.includes(name)) continue
  try {
    console.log(name, await job())
  } catch (error) {
    // 없는 자료는 화면이 '지금은 볼 수 없음'으로 알림. 배포는 멈추지 않음
    const reason = error instanceof Error ? error.message : String(error)
    console.log(`::warning::날씨의 ${name} 자료를 받지 못했습니다: ${reason}`)
  }
}
