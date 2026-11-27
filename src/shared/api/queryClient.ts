import { QueryClient } from '@tanstack/react-query'

/**
 * 앱 전체가 함께 쓰는 TanStack Query 캐시.
 * 자료는 모두 배포한 정적 파일이라 창 초점·재연결 때 다시 받지 않고, 실패하면 각 호출부가 대체 자료로 넘어가므로 재시도하지 않습니다.
 * 오프라인 보관은 서비스 워커 캐시가 맡으므로 쿼리 결과를 따로 저장하지 않습니다.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  },
})
