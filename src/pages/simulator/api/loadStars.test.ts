// loadStars.ts의 테스트입니다. 검사하는 주제: 사이트 안의 별 자료를 받아 해석하기.

import { SKY_FILES } from '@/shared/config'
import { loadStars } from './loadStars'

describe('loadStars', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('사이트 안의 별 자료를 받아 별 수만큼 해석한다', async () => {
    // 별 두 개(12바이트)
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(new Uint8Array(12)))
    vi.stubGlobal('fetch', fetchMock)
    const stars = await loadStars()
    expect(stars.count).toBe(2)
    const input: unknown = fetchMock.mock.calls[0]?.[0]
    expect(input instanceof Request ? input.url : null).toBe(
      new URL(SKY_FILES.stars, location.href).href,
    )
  })

  it('받지 못하면 상태 코드를 담은 오류를 낸다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('', { status: 404 })),
    )
    await expect(loadStars()).rejects.toThrow('별 자료를 받지 못했습니다 (404)')
  })
})
