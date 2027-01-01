// 단위 바꾸기와 표기. 자료는 모두 국제 단위(섭씨·m/s·mm·hPa·m)이고, 화면에 적을 때만 바꿉니다.

import type { Locale } from '@/shared/i18n'
import type { LatLon } from '@/shared/lib'
import type { Unit } from './layers'

/** metric: 섭씨·km/h·mm, uk: 섭씨·mph·mm, us: 화씨·mph·inch */
export type UnitSystem = 'metric' | 'uk' | 'us'

interface Measure {
  /** 원래 단위의 값 → 화면 값 */
  from: (value: number) => number
  label: string
  digits: number
}

const plain = (label: string, digits = 0, scale = 1): Measure => ({
  from: (value) => value * scale,
  label,
  digits,
})

export function measure(unit: Unit, system: UnitSystem): Measure {
  const imperial = system === 'us'
  switch (unit) {
    case 'temp':
      return imperial
        ? { from: (c) => c * 1.8 + 32, label: '°F', digits: 0 }
        : plain('°C')
    case 'rain':
      return imperial ? plain('in/h', 2, 1 / 25.4) : plain('mm/h', 1)
    case 'snow':
      return imperial ? plain('in/h', 2, 1 / 25.4) : plain('mm/h', 1)
    case 'speed':
      return system === 'metric'
        ? plain('km/h', 0, 3.6)
        : plain('mph', 0, 2.23694)
    case 'pressure':
      return plain('hPa')
    case 'percent':
      return plain('%')
    case 'depth':
      return imperial ? plain('ft', 1, 3.28084) : plain('cm', 0, 100)
    case 'wave':
      return imperial ? plain('ft', 0, 3.28084) : plain('m', 1)
    case 'tide':
      return imperial ? plain('ft', 1, 3.28084) : plain('m', 2)
    case 'vapour':
      return plain('kg/m²')
    case 'sun':
      return plain('W/m²')
    case 'energy':
      return plain('J/kg')
    case 'height':
      return imperial ? plain('ft', 0, 3.28084) : plain('m')
    case 'decametre':
      return plain('dam')
    case 'vorticity':
      return plain('×10⁻⁵/s')
    case 'difference':
      return imperial ? plain('°F Δ', 1, 1.8) : plain('°C Δ', 1)
    case 'distance':
      return system === 'metric' ? plain('km') : plain('mi', 1, 0.621371)
    case 'second':
      return plain('s')
    case 'none':
      return plain('')
  }
}

/** 숫자만. −0은 0으로 적음 */
export function reading(value: number, unit: Unit, system: UnitSystem): string {
  const { from, digits } = measure(unit, system)
  const shown = Number(from(value).toFixed(digits))
  return (shown === 0 ? 0 : shown).toLocaleString('en-US', {
    // 기압 1013처럼 네 자리까지는 쉼표 없이
    useGrouping: Math.abs(shown) >= 10_000,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

/** 기온은 도 표시만(예: -8°) */
export const degrees = (celsius: number, system: UnitSystem) =>
  `${reading(celsius, 'temp', system)}°`

export const withUnit = (value: number, unit: Unit, system: UnitSystem) =>
  `${reading(value, unit, system)} ${measure(unit, system).label}`

const POINTS: Record<Locale, readonly string[]> = {
  ko: ['북', '북동', '동', '남동', '남', '남서', '서', '북서'],
  en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
}
/** 방위각(북 0도, 시계 방향) → 여덟 방향 이름 */
export const compass = (degree: number, locale: Locale) =>
  POINTS[locale][Math.round((((degree % 360) + 360) % 360) / 45) % 8]

/** 바람이 불어오는 쪽의 방위각 */
export const windFrom = (u: number, v: number) =>
  (Math.atan2(-u, -v) * 180) / Math.PI + (Math.atan2(-u, -v) < 0 ? 360 : 0)

/** 위도·경도를 사람이 읽는 말로: 25.14°N 74.37°W */
export const coordinates = ({ lat, lon }: LatLon) => {
  const east = ((((lon + 180) % 360) + 360) % 360) - 180
  return `${Math.abs(lat).toFixed(2)}°${lat < 0 ? 'S' : 'N'} ${Math.abs(east).toFixed(2)}°${east < 0 ? 'W' : 'E'}`
}
