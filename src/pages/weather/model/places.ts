// 도시·나라 이름과 찾기. 자료는 public/weather/places.json(scripts/weather/places.py).

import { type } from 'arktype'
import { distanceKm } from '@/shared/lib'
import type { LatLon } from '@/shared/lib'
import type { Text } from './text'

const placesSchema = type({
  cities: type([
    'string',
    'string',
    'string',
    'number',
    'number',
    'number',
    'string',
    'number',
  ]).array(),
  countries: type([
    'string',
    'string',
    'string',
    'number',
    'number',
    'number',
  ]).array(),
})

export interface City extends LatLon {
  name: Text
  country: string
  /** 천 명 */
  population: number
  zone: string
  capital: boolean
}
export interface Country extends LatLon {
  code: string
  name: Text
  /** 작을수록 큰 나라 */
  rank: number
}
export interface Places {
  cities: City[]
  countries: Country[]
}

export function parsePlaces(value: unknown): Places | null {
  const data = placesSchema(value)
  if (data instanceof type.errors) return null
  return {
    cities: data.cities.map(
      ([ko, en, country, lat, lon, population, zone, capital]) => ({
        name: { ko, en },
        country,
        lat,
        lon,
        population,
        zone,
        capital: capital === 1,
      }),
    ),
    countries: data.countries.map(([code, ko, en, lat, lon, rank]) => ({
      code,
      name: { ko, en },
      lat,
      lon,
      rank,
    })),
  }
}

/** 띄어쓰기·대소문자·강세 부호를 무시하고 견주려고 */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f\s\-'’]/g, '')
    .normalize('NFC')
    .toLowerCase()

/** 꼭 같은 이름 → 앞 글자가 같은 이름 → 이름 안에 든 것. 같은 순위면 큰 도시 먼저(목록이 인구 순) */
export function searchCities(
  cities: readonly City[],
  query: string,
  limit = 8,
): City[] {
  const wanted = plain(query)
  if (!wanted) return []
  const groups: City[][] = [[], [], []]
  for (const city of cities) {
    const names = [plain(city.name.ko), plain(city.name.en)]
    const rank = names.includes(wanted)
      ? 0
      : names.some((name) => name.startsWith(wanted))
        ? 1
        : wanted.length > 1 && names.some((name) => name.includes(wanted))
          ? 2
          : -1
    if (rank >= 0) groups[rank].push(city)
  }
  return groups.flat().slice(0, limit)
}

/** 가장 가까운 도시와 거리(km) */
export function nearestCity(cities: readonly City[], place: LatLon) {
  let best: { city: City; away: number } | undefined
  for (const city of cities) {
    // 위도 차이만으로 이미 더 멀면 건너뜀
    if (best && Math.abs(city.lat - place.lat) * 111 > best.away) continue
    const away = distanceKm(place, city)
    if (!best || away < best.away) best = { city, away }
  }
  return best
}
