// 내가 올린 층: GeoJSON·KML·GPX·CSV 파일에서 점과 선만 꺼냅니다. 파일은 이 브라우저 밖으로 나가지 않습니다.

import type { LatLon } from '@/shared/lib'

export interface OwnLayer {
  id: string
  name: string
  points: (LatLon & { name?: string })[]
  ways: LatLon[][]
}

/** 너무 큰 파일로 화면이 멎지 않게 */
export const MOST_BYTES = 8_000_000
const MOST_POINTS = 20_000

const isSpot = (lat: number, lon: number) =>
  Number.isFinite(lat) &&
  Number.isFinite(lon) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lon) <= 360

const pick = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null
    ? Reflect.get(value, key)
    : undefined

type Shapes = Pick<OwnLayer, 'points' | 'ways'>

/** 좌표 배열의 깊이로 점·선·여러 선을 가름: [x, y] → 점, [[x, y]…] → 선 */
function walk(value: unknown, shapes: Shapes, single: boolean, name?: string) {
  if (!Array.isArray(value)) return
  const spot = (one: unknown): LatLon | undefined => {
    if (!Array.isArray(one)) return undefined
    const [lon, lat] = one.map(Number)
    return isSpot(lat, lon) ? { lat, lon } : undefined
  }
  if (typeof value[0] === 'number') {
    const at = spot(value)
    if (at) shapes.points.push({ ...at, name })
  } else if (Array.isArray(value[0]) && typeof value[0][0] === 'number') {
    const line = value.map(spot).filter((at) => at !== undefined)
    if (single) shapes.points.push(...line.map((at) => ({ ...at, name })))
    else if (line.length > 1) shapes.ways.push(line)
  } else for (const part of value) walk(part, shapes, single, name)
}

function geojson(value: unknown, shapes: Shapes, name?: string) {
  const kind = pick(value, 'type')
  const features = pick(value, 'features')
  const geometries = pick(value, 'geometries')
  if (Array.isArray(features)) for (const one of features) geojson(one, shapes)
  else if (Array.isArray(geometries))
    for (const one of geometries) geojson(one, shapes, name)
  else if (kind === 'Feature') {
    const title = pick(pick(value, 'properties'), 'name')
    geojson(
      pick(value, 'geometry'),
      shapes,
      typeof title === 'string' ? title : undefined,
    )
  } else
    walk(
      pick(value, 'coordinates'),
      shapes,
      kind === 'Point' || kind === 'MultiPoint',
      name,
    )
}

function xml(text: string, shapes: Shapes) {
  const file = new DOMParser().parseFromString(text, 'application/xml')
  if (file.querySelector('parsererror')) return
  const titleOf = (element: Element) =>
    element.getElementsByTagName('name').item(0)?.textContent.trim() ||
    undefined
  // KML: "경도,위도[,높이]"를 빈칸으로 이어 적음
  for (const mark of file.getElementsByTagName('Placemark'))
    for (const list of mark.getElementsByTagName('coordinates')) {
      const line = list.textContent
        .trim()
        .split(/\s+/)
        .map((one) => one.split(',').map(Number))
      walk(line.length > 1 ? line : line[0], shapes, false, titleOf(mark))
    }
  const spots = (elements: Iterable<Element>) =>
    [...elements]
      .map((one) => ({
        lat: Number(one.getAttribute('lat') ?? NaN),
        lon: Number(one.getAttribute('lon') ?? NaN),
        name: titleOf(one),
      }))
      .filter(({ lat, lon }) => isSpot(lat, lon))
  shapes.points.push(...spots(file.getElementsByTagName('wpt')))
  for (const [parts, point] of [
    ['trkseg', 'trkpt'],
    ['rte', 'rtept'],
  ])
    for (const part of file.getElementsByTagName(parts)) {
      const line = spots(part.getElementsByTagName(point))
      if (line.length > 1) shapes.ways.push(line)
    }
}

/** 첫 줄에서 위도·경도 칸을 찾음. 따옴표로 묶인 칸 안의 쉼표도 지킴 */
function csv(text: string, shapes: Shapes) {
  const cells = (line: string) =>
    [...line.matchAll(/("([^"]|"")*"|[^,;\t]*)([,;\t]|$)/g)].map((match) =>
      match[1].replace(/^"|"$/g, '').replaceAll('""', '"').trim(),
    )
  const [head, ...lines] = text.trim().split(/\r?\n/)
  const names = cells(head).map((name) => name.toLowerCase())
  const find = (...wanted: string[]) =>
    names.findIndex((name) => wanted.includes(name))
  const lat = find('lat', 'latitude', 'y', '위도')
  const lon = find('lon', 'lng', 'long', 'longitude', 'x', '경도')
  const title = find('name', 'title', 'label', '이름')
  if (lat < 0 || lon < 0) return
  for (const line of lines) {
    const row = cells(line)
    if (row[lat] && isSpot(Number(row[lat]), Number(row[lon])))
      shapes.points.push({
        lat: Number(row[lat]),
        lon: Number(row[lon]),
        name: row[title] || undefined,
      })
  }
}

/** 읽을 점이나 선이 없으면 undefined */
export function readOwn(name: string, text: string): OwnLayer | undefined {
  const shapes: Shapes = { points: [], ways: [] }
  const start = text.trimStart()
  if (start.startsWith('{') || start.startsWith('['))
    try {
      geojson(JSON.parse(start), shapes)
    } catch {
      return undefined
    }
  else if (start.startsWith('<')) xml(start, shapes)
  else csv(start, shapes)
  const count =
    shapes.points.length + shapes.ways.reduce((sum, way) => sum + way.length, 0)
  if (!count || count > MOST_POINTS) return undefined
  return {
    id: crypto.randomUUID(),
    name: name.replace(/\.[^.]+$/, ''),
    ...shapes,
  }
}
