// 창이 열릴 때 받는 자료의 질의 모음. 없는 자료는 빈 값으로 두고 화면이 그 칸을 감춥니다.

import { queryOptions } from '@tanstack/react-query'
import { http } from '@/shared/api'
import type { LatLon } from '@/shared/lib'
import {
  parseCyclones,
  parseVolcanoes,
  parseFires,
  parseModels,
  parseOrbits,
  parseQuakes,
  parseStations,
} from '../model/live'
import { forecastCell, pointCell } from '../model/data'
import type { Model } from '../model/data'
import { parseRecent, readNormals } from '../model/normals'
import { parseTides } from '../model/tides'
import { ROOT, loadModel, loadPoint, unpack } from './load'
import type { Source } from './load'

const file = <T>(source: Source, name: string, parse: (value: unknown) => T) =>
  queryOptions({
    queryKey: ['weather', source.base, name],
    queryFn: async ({ signal }) =>
      parse(await http.get(`${source.base}${name}`, { signal }).json()),
    staleTime: Infinity,
    retry: false,
  })

/** 고른 예보 모델의 층 목록 */
export const modelFramesQuery = (source: Source | undefined, id: Model) =>
  queryOptions({
    queryKey: ['weather', source?.base, 'model', id],
    queryFn: ({ signal }) => {
      if (!source) throw new Error('예보를 아직 받지 못함')
      return loadModel(source, id, signal)
    },
    enabled: Boolean(source) && id !== 'ecmwf',
    staleTime: Infinity,
    retry: false,
  })

export const pointQuery = (source: Source, place: LatLon) => {
  const { at } = forecastCell(source.meta, place)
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
export const volcanoesQuery = (source: Source) =>
  file(source, 'volcanoes.json', parseVolcanoes)
export const starlinkQuery = (source: Source) =>
  file(source, 'starlink.json', parseOrbits)
export const recentQuery = (source: Source) =>
  file(source, 'recent.json', parseRecent)

/** 평년값. 바다뿐인 칸은 파일이 없어 빈 값 */
export const normalsQuery = (place: LatLon) => {
  const { row, column, at } = pointCell(place)
  return queryOptions({
    queryKey: ['weather', 'normals', at.lat, at.lon],
    queryFn: async ({ signal }) => {
      const response = await http.get(`${ROOT}normals/${row}-${column}.bin`, {
        signal,
        throwHttpErrors: false,
      })
      return response.ok
        ? (readNormals(await unpack(await response.arrayBuffer()), place) ??
            null)
        : null
    },
    staleTime: Infinity,
    retry: 1,
  })
}

/** 그 둘레의 조석 상수(검조소와 세계 모형). 바닷가가 아닌 칸은 파일이 없어 빈 값 */
export const tidesQuery = (place: LatLon) => {
  const { row, column } = pointCell(place)
  return queryOptions({
    queryKey: ['weather', 'tides', row, column],
    queryFn: async ({ signal }) => {
      const response = await http.get(`${ROOT}tides/${row}-${column}.json`, {
        signal,
        throwHttpErrors: false,
      })
      return response.ok ? parseTides(await response.json()) : null
    },
    staleTime: Infinity,
    retry: 1,
  })
}
