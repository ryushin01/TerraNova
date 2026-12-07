// HTTP 요청 도구(ky)의 공통 설정입니다. 앱 코드는 fetch를 직접 부르지 않고 이 http를 씁니다.
// 한곳에서 만들면 "다시 시도 안 함, 시간 제한 없음" 같은 규칙이 모든 요청에 똑같이 적용됩니다.

import ky from 'ky'

/**
 * 사이트 안의 파일을 받는 HTTP 클라이언트.
 * - retry: 0 → 실패해도 다시 시도하지 않습니다. 다시 시도하는 일은 서비스 워커 캐시와 대체 자료(내장 스냅숏)가 맡습니다.
 * - timeout: false → ky의 기본 10초 제한을 끕니다(느린 회선에서 큰 텍스처를 받다가 끊기지 않게).
 * - baseUrl → 상대 경로를 지금 페이지 주소 기준으로 풉니다. 브라우저와 테스트(jsdom)에서 같은 주소를 부르게 됩니다.
 *   서버(사전 렌더링)에는 location이 없어 undefined로 둡니다. `조건 ? A : B`는 삼항 연산자입니다.
 */
export const http = ky.create({
  retry: 0,
  timeout: false,
  baseUrl: typeof location === 'undefined' ? undefined : location.href,
})
