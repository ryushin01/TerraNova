import { LAND_GRID_SIZE, TEXTURES } from '@/shared/config'
import { loadFloodCurve } from './loadFloodCurve'

describe('loadFloodCurve', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('사이트 안의 육지 고도 격자를 받아 침수 면적 곡선을 만든다', async () => {
    // 모두 해발 0m(값 51)인 육지 → 해수면이 오르면 침수 면적이 늘어남
    const grid = new Uint8Array(
      LAND_GRID_SIZE.width * LAND_GRID_SIZE.height,
    ).fill(51)
    const fetchMock = vi.fn().mockResolvedValue(new Response(grid))
    vi.stubGlobal('fetch', fetchMock)
    const curve = await loadFloodCurve()
    expect(curve).toBeInstanceOf(Float64Array)
    expect(curve.length).toBeGreaterThan(0)
    expect(fetchMock).toHaveBeenCalledOnce()
    const input: unknown = fetchMock.mock.calls[0]?.[0]
    expect(input instanceof Request ? input.url : null).toBe(
      new URL(TEXTURES.landGrid, location.href).href,
    )
  })

  it('받지 못하면 상태 코드를 담은 오류를 내고 다시 시도하지 않는다', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('', { status: 404 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(loadFloodCurve()).rejects.toThrow(
      '육지 고도 자료를 받지 못했습니다 (404)',
    )
    expect(fetchMock).toHaveBeenCalledOnce()
  })
})
