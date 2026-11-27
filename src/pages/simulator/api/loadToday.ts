import { queryOptions } from '@tanstack/react-query'
import { http, queryClient } from '@/shared/api'
import { TODAY_DATA } from '@/shared/config'
import type { TodayData } from '../model/today/today'

/** 사이트에 넣은 오늘의 지구 자료를 읽습니다. 받지 못했거나 모양이 다르면 null */
export async function loadToday(
  signal?: AbortSignal,
): Promise<TodayData | null> {
  try {
    const [json, { parseTodayData }] = await Promise.all([
      http.get(TODAY_DATA, { signal }).json<unknown>(),
      import('../model/today/parse'),
    ])
    return parseTodayData(json)
  } catch {
    return null
  }
}

/** 오늘의 지구 자료 쿼리 (취소 신호는 TanStack Query가 넘김) */
export const todayQuery = queryOptions({
  queryKey: ['today'],
  queryFn: ({ signal }) => loadToday(signal),
})

/**
 * 오늘의 지구 자료를 쿼리 캐시를 거쳐 받습니다.
 * 스토어가 다시 부를 때(스냅숏을 보여 준 뒤 등)는 사이트 자료를 다시 시도하도록 늘 새로 받습니다
 */
export function fetchToday(): Promise<TodayData | null> {
  return queryClient.fetchQuery({ ...todayQuery, staleTime: 0 })
}

/**
 * 사이트 안 자료 파일도 받지 못할 때(서비스 워커 캐시도 없이 오프라인 등) 쓰는 대체 자료.
 * 코드 묶음에 넣어 둔 스냅숏(저장소에 커밋한 때의 USGS·NOAA 자료)이며, 필요할 때만 따로 받습니다
 */
export async function loadTodaySnapshot(): Promise<TodayData | null> {
  try {
    const [snapshot, { parseTodayData }] = await Promise.all([
      import('./today-snapshot.json'),
      import('../model/today/parse'),
    ])
    return parseTodayData(snapshot.default)
  } catch {
    return null
  }
}
