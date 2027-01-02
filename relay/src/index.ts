// 브라우저가 바로 부를 수 없는(CORS가 막히거나 열쇠가 필요한) 공개 자료를 대신 받아 그대로 넘기는 중계 서버입니다.
// 무료 Worker의 계산 시간(요청마다 10ms)을 지키려고 내용은 읽지 않고 흘려보내기만 합니다. 풀이는 모두 브라우저가 합니다.

import { upstream } from './routes.ts'
import type { Env } from './routes.ts'

const SITES = ['https://ryushin01.github.io', 'http://localhost:']

const allowed = (origin: string | null): origin is string =>
  origin !== null &&
  (origin === SITES[0] || /^http:\/\/localhost:\d+$/.test(origin))

const fail = (status: number, headers: Headers) => {
  headers.set('cache-control', 'no-store')
  return new Response(null, { status, headers })
}

export default {
  async fetch(
    request: Request,
    env: Env,
    context: { waitUntil: (work: Promise<unknown>) => void },
  ): Promise<Response> {
    const origin = request.headers.get('origin')
    const headers = new Headers({ vary: 'origin' })
    // 우리 사이트에서 온 요청만 받음. 남이 이 서버를 공짜 중계로 쓰지 못하게 함
    if (!allowed(origin)) return fail(403, headers)
    headers.set('access-control-allow-origin', origin)
    if (request.method !== 'GET') return fail(405, headers)

    const url = new URL(request.url)
    const source = upstream(url, env)
    if (!source) return fail(404, headers)

    // 열쇠가 든 진짜 주소 대신 우리 주소를 이름표로 써서 보관함
    const cache = await caches.open('relay')
    const key = new Request(`${url.origin}${url.pathname}${url.search}`)
    let answer = await cache.match(key)
    if (!answer) {
      let fresh: Response
      try {
        fresh = await fetch(source.url, {
          headers: { 'user-agent': 'terranova-relay', ...source.headers },
          signal: AbortSignal.timeout(25_000),
        })
      } catch {
        return fail(504, headers)
      }
      if (!fresh.ok) {
        // 막힌 까닭을 밖에서 알 수 있게 상대의 상태 번호만 남김
        headers.set('x-upstream', String(fresh.status))
        return fail(502, headers)
      }
      answer = new Response(fresh.body, {
        headers: {
          'content-type':
            fresh.headers.get('content-type') ?? 'application/octet-stream',
          'cache-control': `public, max-age=${source.seconds}`,
        },
      })
      context.waitUntil(cache.put(key, answer.clone()))
    }
    for (const name of ['content-type', 'cache-control', 'age']) {
      const value = answer.headers.get(name)
      if (value) headers.set(name, value)
    }
    headers.set('access-control-expose-headers', 'age')
    return new Response(answer.body, { headers })
  },
}
