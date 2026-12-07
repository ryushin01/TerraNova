// 침수 면적 계산에 쓰는 육지 고도 자료를 받아 오는 코드입니다.
// pages/simulator/api는 "사이트 안의 파일을 받아 오는 일"을 모아 둔 곳입니다(외부 서버를 부르지 않음).

import { queryOptions } from '@tanstack/react-query'
import { http } from '@/shared/api'
import { LAND_GRID_SIZE, TEXTURES } from '@/shared/config'
import { buildFloodCurve } from '../model/world/engine'

/**
 * 육지 고도 격자(512×256칸, 한 칸 1바이트)를 받아 침수 면적 곡선으로 바꿉니다. 받지 못하면 오류를 던집니다.
 * signal은 취소 신호: 페이지를 떠나면 TanStack Query가 이 신호로 요청을 끊습니다
 */
export async function loadFloodCurve(
  signal?: AbortSignal,
): Promise<Float64Array> {
  const response = await http.get(TEXTURES.landGrid, {
    signal,
    // throwHttpErrors: false → 404 같은 응답에도 ky가 예외를 던지지 않게 하고, 아래에서 직접 확인해 알기 쉬운 오류 글을 냅니다
    throwHttpErrors: false,
  })
  if (!response.ok)
    throw new Error(`육지 고도 자료를 받지 못했습니다 (${response.status})`)
  // 응답을 바이트 배열로. arrayBuffer()는 글자가 아닌 "날것의 바이트"를 받을 때 씁니다
  const grid = new Uint8Array(await response.arrayBuffer())
  return buildFloodCurve(grid, LAND_GRID_SIZE.width, LAND_GRID_SIZE.height)
}

/**
 * 침수 면적 곡선의 쿼리 설정. queryOptions로 만들어 두면 useQuery(floodCurveQuery)처럼 어디서나 같은 키·함수를 씁니다.
 * - queryKey: 캐시에서 이 자료를 가리키는 이름
 * - staleTime: Infinity → 받은 자료를 영원히 "신선하다"고 봄(다시 받지 않음). 배포된 파일에서 계산한 값이라 바뀌지 않습니다
 * - gcTime: Infinity → 쓰는 컴포넌트가 없어져도 캐시에서 지우지 않음
 */
export const floodCurveQuery = queryOptions({
  queryKey: ['flood-curve'],
  queryFn: ({ signal }) => loadFloodCurve(signal),
  staleTime: Infinity,
  gcTime: Infinity,
})
