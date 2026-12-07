// '오늘의 지구' 자료를 받아 오는 코드입니다. 세 단계의 안전망이 있습니다:
// 1) 사이트 안의 data/today.json(배포할 때 넣은 최신 자료. 서비스 워커가 캐시해 오프라인에서도 됨)
// 2) 그것도 못 받으면 코드에 넣어 둔 스냅숏(today-snapshot.json)
// 3) 둘 다 안 되면 화면에 오류 상태를 보여 줌

import { queryOptions } from '@tanstack/react-query'
import { http, queryClient } from '@/shared/api'
import { TODAY_DATA } from '@/shared/config'
import type { TodayData } from '../model/today/today'

/** 사이트에 넣은 오늘의 지구 자료를 읽습니다. 받지 못했거나 모양이 다르면 null(예외를 던지지 않음) */
export async function loadToday(
  signal?: AbortSignal,
): Promise<TodayData | null> {
  try {
    // 자료 받기와 검사 코드 받기를 동시에(Promise.all). 검사 코드(ArkType)는 첫 화면 묶음에 없으므로 여기서 동적으로 가져옵니다.
    // .json<unknown>(): 응답을 JSON으로 읽되 타입은 "아직 모름"으로 둡니다(검사를 통과해야 쓸 수 있게)
    const [json, { parseTodayData }] = await Promise.all([
      http.get(TODAY_DATA, { signal }).json<unknown>(),
      import('../model/today/parse'),
    ])
    return parseTodayData(json)
    // 네트워크 오류, JSON이 아닌 응답(오류 페이지의 HTML 등) 모두 여기로 옵니다
  } catch {
    return null
  }
}

/** 오늘의 지구 자료의 쿼리 설정. 취소 신호(signal)는 TanStack Query가 넘겨줍니다 */
export const todayQuery = queryOptions({
  queryKey: ['today'],
  queryFn: ({ signal }) => loadToday(signal),
})

/**
 * 쿼리 캐시를 거쳐 오늘의 지구 자료를 받습니다(컴포넌트 밖, 상태 저장소에서 부를 때 씀).
 * staleTime: 0으로 늘 새로 받습니다: 스냅숏을 보여 준 뒤 다시 부르면 사이트 자료를 다시 시도해야 하기 때문입니다
 */
export function fetchToday(): Promise<TodayData | null> {
  return queryClient.fetchQuery({ ...todayQuery, staleTime: 0 })
}

/**
 * 사이트 안의 자료 파일도 받지 못할 때(서비스 워커 캐시도 없이 오프라인인 첫 방문 등) 쓰는 대체 자료.
 * 코드 묶음에 넣어 둔 스냅숏(배포할 때의 USGS·NOAA 자료)이며, 필요할 때만 따로 받습니다.
 * JSON 파일을 import()로 가져오면 내용이 default에 들어옵니다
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
