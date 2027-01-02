// 날씨 자료를 받습니다. 배포 때 만든 새 예보(data/)를 먼저, 없으면 저장소에 든 지난 표본(sample/)을 씁니다.

import { http } from '@/shared/api'
import type { LatLon } from '@/shared/lib'
import {
  parseMeta,
  parseModelFrames,
  forecastCell,
  readPoint,
} from '../model/data'
import type { Meta, Model, ModelFrames, PointForecast } from '../model/data'
import { parsePlaces } from '../model/places'

export const ROOT = `${import.meta.env.BASE_URL}weather/`

export interface Source {
  meta: Meta
  /** 자료 폴더 주소 */
  base: string
  /** 지난 표본이라 오늘 예보가 아님 */
  sample: boolean
}

export async function loadSource(): Promise<Source> {
  for (const folder of ['data', 'sample']) {
    const base = `${ROOT}${folder}/`
    const meta = await http
      .get(`${base}meta.json`)
      .json()
      .then(parseMeta)
      .catch(() => null)
    if (meta) return { meta, base, sample: folder === 'sample' }
  }
  throw new Error('예보 자료를 받지 못했습니다')
}

/** 고른 모델의 층 목록. 받지 못하면 오류 */
export async function loadModel(
  source: Source,
  id: Model,
  signal?: AbortSignal,
): Promise<ModelFrames> {
  const base = `${source.base}${id}/`
  const layers = parseModelFrames(
    await http.get(`${base}meta.json`, { signal }).json(),
    source.meta.run,
  )
  if (!layers) throw new Error(`${id} 자료의 모양이나 시각이 맞지 않음`)
  return { id, base, layers }
}

export const loadPlaces = async () =>
  parsePlaces(await http.get(`${ROOT}places.json`).json())

export const loadLines = (name: 'lines' | 'roads') =>
  http.get(`${ROOT}${name}.bin`).arrayBuffer()

/** gzip을 풂 */
export const unpack = (body: ArrayBuffer) =>
  new Response(
    new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer()

/** 지점이 든 5도 칸의 파일을 받아 그 자리의 예보를 꺼냄 */
export async function loadPoint(
  source: Source,
  place: LatLon,
  signal?: AbortSignal,
): Promise<PointForecast> {
  const { row, column } = forecastCell(source.meta, place)
  const body = await http
    .get(`${source.base}p/${row}-${column}.bin`, { signal })
    .arrayBuffer()
  return readPoint(await unpack(body), source.meta, place)
}
