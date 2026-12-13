// 오프라인에서도 지구가 보이도록, 이미 받은 파일을 서비스 워커 캐시에 넣어 두는 도우미입니다.
// 서비스 워커: 페이지와 네트워크 사이에 끼어 요청을 가로채는 브라우저의 백그라운드 스크립트.
// 한 번 받은 파일을 캐시에 넣어 두었다가 인터넷이 끊겨도 돌려줄 수 있습니다(public/sw.js).

import { http } from '../api'

/**
 * 이미 받은 파일들을 서비스 워커를 거쳐 한 번 더 요청해, 서비스 워커 캐시에 들어가게 합니다.
 *
 * 왜 필요한가: 첫 방문에서는 서비스 워커가 페이지를 맡기 "전"에 텍스처를 받습니다.
 * 그때 받은 파일은 서비스 워커를 거치지 않았으니 캐시에 없고, 그대로 두면 오프라인에서 지구가 안 보입니다.
 * 그래서 지구가 보인 뒤에 이 함수를 불러 같은 주소를 다시 요청합니다.
 * 다시 내려받지는 않습니다: cache: 'force-cache'가 브라우저의 HTTP 캐시에 있는 것을 먼저 쓰게 합니다.
 * async 함수는 Promise를 돌려주고, 안에서 await로 결과를 기다릴 수 있습니다.
 */
export async function warmOfflineCache(
  urls: readonly string[],
  timeoutMs = 10_000,
): Promise<void> {
  // 서버(사전 렌더링)이거나 서비스 워커를 지원하지 않는 브라우저면 할 일이 없음
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator))
    return
  const container = navigator.serviceWorker
  // controller: 지금 이 페이지를 맡고 있는 서비스 워커. 첫 방문 직후에는 아직 null일 수 있습니다
  if (!container.controller) {
    // 서비스 워커가 페이지를 맡을 때까지(controllerchange) 기다리되, timeoutMs가 지나면 포기합니다.
    // new Promise((resolve) => …): 나중에 resolve를 부르는 순간 기다리던 await가 풀립니다
    const claimed = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), timeoutMs)
      // { once: true }: 한 번 불리면 리스너가 저절로 떼어짐
      container.addEventListener(
        'controllerchange',
        () => {
          clearTimeout(timer)
          resolve(true)
        },
        { once: true },
      )
    })
    if (!claimed) return
  }
  // 모든 주소를 동시에 요청하고 전부 끝날 때까지 기다림(Promise.all).
  // then(성공, 실패) 둘 다 undefined를 돌려줘, 하나가 실패해도 전체가 실패로 끝나지 않게 합니다(캐시 채우기는 "되면 좋은 일")
  await Promise.all(
    urls.map((url) =>
      http.get(url, { cache: 'force-cache' }).then(
        () => undefined,
        () => undefined,
      ),
    ),
  )
}

/**
 * 없어도 되는 자료(4K 지표·별·달)를 지금 받을 수 있는지. 온라인이면 늘 true, 오프라인이면 서비스 워커 캐시에 있을 때만 true.
 * 오프라인에서 캐시에 없는 것을 요청하면 실패한 요청만 남으므로, 그럴 때는 아예 요청하지 않으려는 것입니다
 */
export async function isAvailableOffline(url: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || navigator.onLine) return true
  if (typeof caches === 'undefined') return false
  // caches.match는 모든 캐시에서 같은 주소의 응답을 찾음(상대 주소는 페이지 기준으로 풀림)
  return (await caches.match(url)) !== undefined
}
