// 창이 열릴 때 받는 자료의 질의 모음. 없는 자료는 빈 값으로 두고 화면이 그 칸을 감춥니다.

import { queryOptions } from '@tanstack/react-query'
import { http } from '@/shared/api'
import type { LatLon } from '@/shared/lib'
import {
  parseCyclones,
  parseFires,
  parseModels,
  parseOrbits,
  parseQuakes,
  parseStations,
} from '../model/live'
import { pointCell } from '../model/data'
import { loadPoint } from './load'
import type { Source } from './load'

const file = <T>(source: Source, name: string, parse: (value: unknown) => T) =>
  queryOptions({
    queryKey: ['weather', source.base, name],
    queryFn: async ({ signal }) =>
      parse(await http.get(`${source.base}${name}`, { signal }).json()),
    staleTime: Infinity,
    retry: false,
  })

export const pointQuery = (source: Source, place: LatLon) => {
  const { at } = pointCell(place)
  return queryOptions({
    queryKey: ['weather', source.base, 'point', at.lat, at.lon],
    queryFn: ({ signal }) => loadPoint(source, place, signal),
    staleTime: Infinity,
    retry: 1,
  })
}
export const stationsQuery = (source: Source) =>
  file(source, 'stations.json', parseStations)
export const modelsQuery = (source: Source) =>
  file(source, 'models.json', (value) => parseModels(value) ?? null)
export const orbitsQuery = (source: Source) =>
  file(source, 'satellites.json', parseOrbits)
export const quakesQuery = (source: Source) =>
  file(source, 'quakes.json', parseQuakes)
export const firesQuery = (source: Source) =>
  file(source, 'fires.json', parseFires)
export const cyclonesQuery = (source: Source) =>
  file(source, 'cyclones.json', parseCyclones)
