// 단위 바꾸기, 날씨 이름 고르기, 체감 온도의 시험.

import { describe, expect, it } from 'vitest'
import { condition, feelsLike } from './forecast'
import { measure, reading } from './units'
import type { Unit } from './layers'

describe('단위', () => {
  it.each<[Unit, number, string, string]>([
    ['temp', 20, '20 °C', '68 °F'],
    ['rain', 25.4, '25.4 mm/h', '1.00 in/h'],
    ['snow', 25.4, '25.4 mm/h', '1.00 in/h'],
    ['speed', 10, '36 km/h', '22 mph'],
    ['pressure', 1013, '1013 hPa', '1013 hPa'],
    ['percent', 50, '50 %', '50 %'],
    ['depth', 1, '100 cm', '3.3 ft'],
    ['wave', 2, '2.0 m', '7 ft'],
    ['tide', 1, '1.00 m', '3.3 ft'],
    ['vapour', 30, '30 kg/m²', '30 kg/m²'],
    ['sun', 500, '500 W/m²', '500 W/m²'],
    ['energy', 900, '900 J/kg', '900 J/kg'],
    ['height', 3000, '3000 m', '9843 ft'],
    ['decametre', 540, '540 dam', '540 dam'],
    ['vorticity', 12, '12 ×10⁻⁵/s', '12 ×10⁻⁵/s'],
    ['difference', 1, '1.0 °C Δ', '1.8 °F Δ'],
    ['distance', 10, '10 km', '6.2 mi'],
    ['second', 9, '9 s', '9 s'],
    ['none', 3, '3 ', '3 '],
  ])('%s %f을 %s·%s로 적는다', (unit, value, metric, us) => {
    const write = (system: 'metric' | 'us') =>
      `${reading(value, unit, system)} ${measure(unit, system).label}`
    expect(write('metric')).toBe(metric)
    expect(write('us')).toBe(us)
  })
})

describe('날씨 이름', () => {
  const calm = { cloud: 0, rain: 0, snow: 0, gust: 3, cape: 0, night: false }
  it.each([
    [{ cloud: 5 }, '맑음'],
    [{ cloud: 30 }, '대체로 맑음'],
    [{ cloud: 60, night: true }, '구름 조금'],
    [{ cloud: 90, gust: 20 }, '흐림, 강한 바람'],
    [{ rain: 0.3 }, '약한 비'],
    [{ rain: 2 }, '비'],
    [{ rain: 6 }, '세찬 비'],
    [{ rain: 2, cape: 1500 }, '뇌우'],
    [{ rain: 0.5, snow: 0.2 }, '진눈깨비'],
    [{ rain: 0.5, snow: 0.5 }, '눈'],
    [{ rain: 2, snow: 2 }, '많은 눈'],
  ])('%o은 %s', (sample, name) => {
    expect(condition({ ...calm, ...sample }).name.ko).toBe(name)
  })
})

describe('체감 온도', () => {
  it('추우면 바람 냉각, 덥고 습하면 열지수, 그 사이는 기온', () => {
    // 캐나다 기상청 표: −10도에 시속 30km면 −20도
    expect(feelsLike(-10, -15, 30 / 3.6).value).toBeCloseTo(-19.5, 0)
    // 미국 기상청 표: 90°F에 습도 70%면 105~106°F
    const hot = feelsLike(32.2, 26.1, 2)
    expect(hot.by).toBe('heat')
    expect(hot.value * 1.8 + 32).toBeGreaterThan(103)
    expect(hot.value * 1.8 + 32).toBeLessThan(108)
    expect(feelsLike(35, 5, 2).by).toBe('air')
    expect(feelsLike(18, 10, 5)).toEqual({ value: 18, by: 'air' })
  })
})
