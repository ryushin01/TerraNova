// 화면 설정과 즐겨찾기가 이 브라우저에 남고, 깨진 저장값은 버리는지의 시험.

import { beforeEach, describe, expect, it } from 'vitest'
import {
  changeSettings,
  restoreSaved,
  restoreSettings,
  toggleSaved,
  useWeather,
} from './store'

describe('화면 설정과 즐겨찾기', () => {
  beforeEach(() => {
    window.localStorage.clear()
    restoreSaved()
  })

  it('바꾼 설정을 다음에도 되살린다', () => {
    changeSettings({ units: 'us', strength: 0.5, names: false })
    const [key] = Object.keys(window.localStorage)
    changeSettings({ units: 'metric', strength: 0.8, names: true })
    window.localStorage.setItem(
      key,
      JSON.stringify({
        units: 'us',
        strength: 7,
        names: false,
        style: '없는 모양',
      }),
    )
    restoreSettings()
    const { settings } = useWeather.getState()
    expect(settings.units).toBe('us')
    expect(settings.names).toBe(false)
    // 범위를 벗어나거나 모르는 값은 처음 값으로
    expect(settings.strength).toBeLessThanOrEqual(1)
    expect(settings.style).toBe('dots')
    window.localStorage.setItem(key, '{깨짐')
    expect(() => restoreSettings()).not.toThrow()
  })

  it('즐겨찾기는 최근 것이 앞에 열두 곳까지, 다시 누르면 빠진다', () => {
    for (let i = 0; i < 14; i++) toggleSaved({ lat: i, lon: 100 })
    expect(useWeather.getState().saved).toHaveLength(12)
    expect(useWeather.getState().saved[0].lat).toBe(13)
    toggleSaved({ lat: 13, lon: 100 })
    expect(useWeather.getState().saved[0].lat).toBe(12)
    const [key] = Object.keys(window.localStorage)
    window.localStorage.setItem(key, '[{"lat":500}]')
    restoreSaved()
    expect(useWeather.getState().saved).toEqual([])
    window.localStorage.setItem(key, '[깨짐')
    restoreSaved()
    expect(useWeather.getState().saved).toEqual([])
  })
})
