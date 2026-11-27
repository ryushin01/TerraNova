import { queryOptions } from '@tanstack/react-query'
import { http } from '@/shared/api'
import { LAND_GRID_SIZE, TEXTURES } from '@/shared/config'
import { buildFloodCurve } from '../model/world/engine'

/** 육지 고도 격자를 받아 침수 면적 곡선을 만듭니다 (받지 못하면 오류) */
export async function loadFloodCurve(
  signal?: AbortSignal,
): Promise<Float64Array> {
  const response = await http.get(TEXTURES.landGrid, {
    signal,
    throwHttpErrors: false,
  })
  if (!response.ok)
    throw new Error(`육지 고도 자료를 받지 못했습니다 (${response.status})`)
  const grid = new Uint8Array(await response.arrayBuffer())
  return buildFloodCurve(grid, LAND_GRID_SIZE.width, LAND_GRID_SIZE.height)
}

/** 침수 면적 곡선 쿼리. 배포 파일에서 계산한 값이라 한 번 만들면 다시 받지 않습니다 */
export const floodCurveQuery = queryOptions({
  queryKey: ['flood-curve'],
  queryFn: ({ signal }) => loadFloodCurve(signal),
  staleTime: Infinity,
  gcTime: Infinity,
})
