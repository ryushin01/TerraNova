import ky from 'ky'

/**
 * 사이트 안 파일을 받는 HTTP 클라이언트(ky).
 * 예전 fetch 호출과 같게 다시 시도와 시간 제한은 두지 않습니다(재시도는 서비스 워커 캐시와 대체 자료가 맡음).
 * 상대 경로를 지금 페이지 주소 기준으로 풀어, 브라우저와 테스트(jsdom)에서 같은 주소를 부릅니다.
 */
export const http = ky.create({
  retry: 0,
  timeout: false,
  baseUrl: typeof location === 'undefined' ? undefined : location.href,
})
