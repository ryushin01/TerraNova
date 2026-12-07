// loadToday.ts의 테스트입니다. 검사하는 주제: loadToday / fetchToday / loadTodaySnapshot.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 전역 가짜(vi.stubGlobal): fetch·navigator 같은 브라우저 전역을 테스트용 가짜로 바꿉니다. 끝나면 vi.unstubAllGlobals로 되돌립니다.
// 가짜 함수(vi.fn): 콜백 자리에 넣어 불린 횟수와 인자를 확인합니다.

import { queryClient } from '@/shared/api'
import { TODAY_DATA } from '@/shared/config'
import { fetchToday, loadToday, loadTodaySnapshot } from './loadToday'

const data = {
  fetchedAt: '2026-11-20T21:00:00Z',
  quakes: [],
  kp: [{ time: '2026-11-20T18:00:00Z', kp: 2 }],
}

/** fetch 대역이 받은 요청 */
function requestAt(fetchMock: ReturnType<typeof vi.fn>, index = 0) {
  const input: unknown = fetchMock.mock.calls[index]?.[0]
  if (!(input instanceof Request)) throw new Error('요청이 없습니다')
  return input
}

describe('loadToday', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('사이트 안의 자료 파일을 읽는다 (외부 API를 부르지 않음)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json(data))
    vi.stubGlobal('fetch', fetchMock)
    await expect(loadToday()).resolves.toEqual(data)
    expect(fetchMock).toHaveBeenCalledOnce()
    const request = requestAt(fetchMock)
    expect(request.method).toBe('GET')
    expect(request.url).toBe(new URL(TODAY_DATA, location.href).href)
    expect(new URL(request.url).origin).toBe(location.origin)
    expect(TODAY_DATA).toMatch(/data\/today\.json$/)
  })

  it('받지 못했거나 모양이 다르면 null (다시 시도하지 않음)', async () => {
    const notFound = vi
      .fn()
      .mockResolvedValue(new Response('', { status: 404 }))
    vi.stubGlobal('fetch', notFound)
    await expect(loadToday()).resolves.toBeNull()
    expect(notFound).toHaveBeenCalledOnce()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ quakes: 1 })),
    )
    await expect(loadToday()).resolves.toBeNull()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await expect(loadToday()).resolves.toBeNull()
  })

  it('취소 신호를 받으면 요청을 멈추고 null', async () => {
    // 실제 fetch처럼, 이미 취소됐거나 받는 중에 취소되면 실패
    const fetchMock = vi.fn(
      (input: Request) =>
        new Promise<Response>((_, reject) => {
          if (input.signal.aborted) reject(input.signal.reason)
          input.signal.addEventListener('abort', () =>
            reject(input.signal.reason),
          )
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const controller = new AbortController()
    const pending = loadToday(controller.signal)
    controller.abort()
    await expect(pending).resolves.toBeNull()
    expect(requestAt(fetchMock).signal.aborted).toBe(true)
  })
})

describe('fetchToday', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    queryClient.clear()
  })

  it('쿼리 캐시를 거쳐 받고, 다시 부르면 사이트 자료를 새로 받는다', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(Response.json(data))
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchToday()).resolves.toBeNull()
    await expect(fetchToday()).resolves.toEqual(data)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(queryClient.getQueryData(['today'])).toEqual(data)
  })
})

describe('loadTodaySnapshot', () => {
  it('코드에 넣어 둔 스냅숏은 모양이 맞는 오늘의 지구 자료', async () => {
    const snapshot = await loadTodaySnapshot()
    expect(snapshot).not.toBeNull()
    expect(snapshot?.quakes.length).toBeGreaterThan(0)
    expect(Number.isNaN(Date.parse(snapshot?.fetchedAt ?? ''))).toBe(false)
  })
})
