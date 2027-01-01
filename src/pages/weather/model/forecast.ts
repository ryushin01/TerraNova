// 지점 예보를 사람이 읽는 말로: 날씨 이름, 체감 온도, 하루 묶음.

import { valueAt } from './data'
import type { PointForecast } from './data'
import { sunAltitude } from './sky'
import type { Text } from './text'

const HOUR = 3_600_000

export type Sign =
  | 'sun'
  | 'moon'
  | 'sun-cloud'
  | 'moon-cloud'
  | 'cloud'
  | 'rain'
  | 'sleet'
  | 'snow'
  | 'storm'
export interface Condition {
  sign: Sign
  name: Text
}

const text = (ko: string, en: string): Text => ({ ko, en })

interface Sample {
  /** 구름(%), 시간당 강수(mm)와 눈(물로 mm), 돌풍(m/s), 불안정(J/kg) */
  cloud: number
  rain: number
  snow: number
  gust: number
  cape: number
  night: boolean
}

export function condition({
  cloud,
  rain,
  snow,
  gust,
  cape,
  night,
}: Sample): Condition {
  const windy = gust >= 17
  const add = (name: Text): Text =>
    windy ? text(`${name.ko}, 강한 바람`, `${name.en}, gusty`) : name
  if (rain >= 0.1) {
    if (cape > 1000 && rain > 1)
      return { sign: 'storm', name: add(text('뇌우', 'Thunderstorm')) }
    const share = snow / rain
    if (share > 0.7)
      return {
        sign: 'snow',
        name: add(
          rain >= 1 ? text('많은 눈', 'Heavy snow') : text('눈', 'Snow'),
        ),
      }
    if (share > 0.25)
      return { sign: 'sleet', name: add(text('진눈깨비', 'Sleet')) }
    return {
      sign: 'rain',
      name: add(
        rain >= 4
          ? text('세찬 비', 'Heavy rain')
          : rain >= 1
            ? text('비', 'Rain')
            : text('약한 비', 'Light rain'),
      ),
    }
  }
  if (cloud < 15)
    return { sign: night ? 'moon' : 'sun', name: add(text('맑음', 'Clear')) }
  if (cloud < 40)
    return {
      sign: night ? 'moon-cloud' : 'sun-cloud',
      name: add(text('대체로 맑음', 'Mostly clear')),
    }
  if (cloud < 75)
    return {
      sign: night ? 'moon-cloud' : 'sun-cloud',
      name: add(text('구름 조금', 'Partly cloudy')),
    }
  return { sign: 'cloud', name: add(text('흐림', 'Cloudy')) }
}

/** 상대 습도(%): 기온과 이슬점(섭씨) */
export const humidity = (t: number, dew: number) => {
  const grow = (c: number) => Math.exp((17.625 * c) / (243.04 + c))
  return Math.min(100, (100 * grow(dew)) / grow(t))
}

/** 체감 온도와 쓴 식: 추우면 바람 냉각(JAG/TI), 더우면 열지수, 그 사이는 기온 */
export function feelsLike(
  t: number,
  dew: number,
  wind: number,
): { value: number; by: 'chill' | 'heat' | 'air' } {
  const kmh = wind * 3.6
  if (t <= 10 && kmh > 4.8) {
    const v = kmh ** 0.16
    return {
      value: 13.12 + 0.6215 * t - 11.37 * v + 0.3965 * t * v,
      by: 'chill',
    }
  }
  if (t >= 27) {
    const f = t * 1.8 + 32
    const h = humidity(t, dew)
    if (h >= 40) {
      const index =
        -42.379 +
        2.04901523 * f +
        10.14333127 * h -
        0.22475541 * f * h -
        0.00683783 * f * f -
        0.05481717 * h * h +
        0.00122874 * f * f * h +
        0.00085282 * f * h * h -
        0.00000199 * f * f * h * h
      return { value: (index - 32) / 1.8, by: 'heat' }
    }
  }
  return { value: t, by: 'air' }
}

/** 한 시각의 값 묶음 */
export function sampleAt(point: PointForecast, time: number) {
  const pick = (name: string) => valueAt(point, name, time)
  const t = pick('t')
  const u = pick('u')
  const v = pick('v')
  // 비·눈은 그 시각에 끝나는 구간에 쌓인 양이라, 구간 길이로 나눠 시간당으로
  const rate = (name: string) => {
    const line = point.series[name]
    if (!line) return 0
    const next = line.time.findIndex((at) => at >= time)
    const i = Math.max(1, next < 0 ? line.time.length - 1 : next)
    return line.value[i] / ((line.time[i] - line.time[i - 1]) / HOUR)
  }
  return {
    time,
    t,
    dew: pick('td'),
    u,
    v,
    wind: Math.hypot(u, v),
    gust: pick('gust'),
    rain: rate('rain'),
    snow: rate('snow'),
    cloud: pick('cloud'),
    pressure: pick('msl') + 1000,
    cape: pick('cape'),
  }
}
export type Moment = ReturnType<typeof sampleAt>

export const conditionAt = (point: PointForecast, time: number): Condition =>
  condition({
    ...sampleAt(point, time),
    night: sunAltitude(point.at, time) < -0.8,
  })

/** 그 시간대의 날짜 이름표(2027-01-01) */
export const dayKey = (time: number, zone?: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(time)

export interface Day {
  key: string
  /** 그날 한낮의 시각 */
  noon: number
  low: number
  high: number
  rain: number
  condition: Condition
}

/** 날짜별 최고·최저와 강수 합, 낮을 대표하는 날씨 */
export function daily(
  point: PointForecast,
  from: number,
  zone?: string,
): Day[] {
  const line = point.series.t
  if (!line) return []
  // 오늘은 이미 지난 시각까지 넣어야 그날의 최고·최저가 맞음
  const today = dayKey(from, zone)
  const days = new Map<string, number[]>()
  for (const time of line.time) {
    const key = dayKey(time, zone)
    if (key < today) continue
    days.set(key, [...(days.get(key) ?? []), time])
  }
  return (
    [...days]
      .map(([key, times]) => {
        const values = times.map((time) => valueAt(point, 't', time))
        const rain = point.series.rain
        const total = rain
          ? rain.time.reduce(
              (sum, time, i) =>
                sum + (times.includes(time) ? rain.value[i] : 0),
              0,
            )
          : 0
        const light = times.filter((time) => sunAltitude(point.at, time) > 5)
        const shown = light.length ? light : times
        const mean = (name: 'cloud' | 'gust' | 'cape') =>
          shown.reduce((sum, time) => sum + sampleAt(point, time)[name], 0) /
          shown.length
        const wettest = times
          .map((time) => sampleAt(point, time))
          .reduce((a, b) => (b.rain > a.rain ? b : a))
        return {
          key,
          noon: shown[Math.floor(shown.length / 2)],
          low: Math.min(...values),
          high: Math.max(...values),
          rain: total,
          condition: condition({
            cloud: mean('cloud'),
            // 하루에 1mm도 안 되면 비 오는 날로 부르지 않음
            rain: total >= 1 ? Math.max(0.1, wettest.rain) : 0,
            snow: total >= 1 ? wettest.snow : 0,
            gust: mean('gust'),
            cape: mean('cape'),
            night: false,
          }),
        }
      })
      // 몇 시간만 남은 마지막 날은 최고·최저가 뜻이 없어 뺌
      .filter((_, i, all) => i < 10 && i < all.length)
  )
}

/** 앞으로 24시간 강수(mm)와, 다음에 비나 눈이 시작되는 시각 */
export function rainAhead(point: PointForecast, from: number) {
  const line = point.series.rain
  if (!line) return { day: 0, next: undefined }
  let day = 0
  let next: number | undefined
  line.time.forEach((time, i) => {
    if (time <= from) return
    if (time <= from + 24 * HOUR) day += line.value[i]
    if (line.value[i] >= 0.2) next ??= line.time[Math.max(0, i - 1)]
  })
  return { day, next: next === undefined ? undefined : Math.max(next, from) }
}
