// TanStack Query의 캐시 저장소를 만드는 파일입니다.
// TanStack Query는 "서버에서 받은 자료"를 기억해 두고, 같은 자료를 여러 컴포넌트가 요청해도 한 번만 받게 해 줍니다.

import { QueryClient } from '@tanstack/react-query'

/**
 * 앱 전체가 함께 쓰는 쿼리 캐시.
 * - retry: false → 실패하면 호출한 쪽이 대체 자료로 넘어가므로 다시 시도하지 않습니다.
 * - refetchOnWindowFocus / refetchOnReconnect: false → 자료가 모두 배포된 정적 파일이라 창으로 돌아오거나 인터넷이 다시 연결돼도 새로 받을 까닭이 없습니다.
 * 오프라인 보관은 서비스 워커 캐시가 맡으므로 쿼리 결과를 저장소에 따로 저장하지 않습니다.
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
