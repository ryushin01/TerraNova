// shared/config의 텍스처 크기 판정을 검사합니다: 4K 지표는 넓은 화면·충분한 메모리·데이터 절약이 아닐 때만 받는다.

import { prefersLargeTextures, prefersSmallTextures } from './index'

/** 화면 너비 조건(matchMedia)을 흉내 냄: minWidth 이상인 질의에만 맞다고 답함 */
function setWidth(width: number) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => {
    const min = /min-width: (\d+)px/.exec(query)
    const max = /max-width: (\d+)px/.exec(query)
    const matches =
      (min ? width >= Number(min[1]) : true) &&
      (max ? width <= Number(max[1]) : true)
    return Object.assign(new EventTarget(), {
      matches,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
    })
  })
}

/** navigator에 없는 값(deviceMemory·connection)을 이 테스트 동안만 넣음 */
function setNavigator(key: string, value: unknown) {
  Object.defineProperty(navigator, key, { value, configurable: true })
}

describe('텍스처 크기 판정', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    Reflect.deleteProperty(navigator, 'deviceMemory')
    Reflect.deleteProperty(navigator, 'connection')
  })

  it('넓은 화면이고 메모리를 모르면 4K를 받는다', () => {
    setWidth(1440)
    expect(prefersLargeTextures()).toBe(true)
    expect(prefersSmallTextures()).toBe(false)
  })

  it('좁은 화면에는 4K를 주지 않고 작은 텍스처를 쓴다', () => {
    setWidth(390)
    expect(prefersLargeTextures()).toBe(false)
    expect(prefersSmallTextures()).toBe(true)
  })

  it('메모리가 4GB 미만이거나 데이터 절약을 켜면 4K를 받지 않는다', () => {
    setWidth(1440)
    setNavigator('deviceMemory', 2)
    expect(prefersLargeTextures()).toBe(false)
    setNavigator('deviceMemory', 8)
    expect(prefersLargeTextures()).toBe(true)
    setNavigator('connection', { saveData: true })
    expect(prefersLargeTextures()).toBe(false)
  })
})
