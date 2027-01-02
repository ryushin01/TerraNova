// 날씨 모드의 화면 상태(zustand): 시각·층·설정·고른 자리.

import { type } from 'arktype'
import { create } from 'zustand'
import type { LatLon } from '@/shared/lib'
import { startOf } from './data'
import type { Meta, Model } from './data'
import type { Live } from './layers'
import type { Plane } from './now'
import type { OwnLayer } from './own'
import type { UnitSystem } from './units'

/** 고른 자리: 도시를 골랐으면 이름과 시간대까지 */
export interface Place extends LatLon {
  name?: { ko: string; en: string }
  country?: string
  zone?: string
  /** 누른 자리에서 가장 가까운 도시까지(km) */
  away?: number
}

/** 재생 빠르기: 1초에 흐르는 예보 시간 */
export const SPEEDS = [1, 2, 4, 0.5] as const

export interface Settings {
  units: UnitSystem
  style: 'dots' | 'natural' | 'dark'
  shade: 'real' | 'soft' | 'day'
  names: boolean
  borders: boolean
  lights: boolean
  spin: boolean
  /** 가까이 갔을 때의 큰길과 철도 */
  roads: boolean
  /** 예보한 구름양을 구름 무늬로 덮음 */
  cover: boolean
  flow: boolean
  flowAll: boolean
  strength: number
}

interface WeatherState {
  meta?: Meta
  time: number
  playing: boolean
  speed: (typeof SPEEDS)[number]
  /** 지도에 입힐 예보 모델 */
  model: Model
  layer: string
  overlay?: string
  live: readonly Live[]
  /** 비행기 거르기: 갈래(비었으면 모두)와 찾는 글 */
  planes: { kinds: readonly number[]; query: string }
  /** 길을 그릴, 지금 고른 비행기 */
  plane?: Plane
  /** 비 레이더를 되풀이해 흘릴지 */
  radarLoop: boolean
  /** 내가 올린 층(이 화면에만 있고 밖으로 보내지 않음) */
  own: readonly OwnLayer[]
  place?: Place
  /** 즐겨찾기에 둔 자리 */
  saved: readonly Place[]
  /** 지구본 대신 평면 격자 지도 */
  flat: boolean
  settings: Settings
}

const KEY = 'terranova:weather'
const DEFAULTS: Settings = {
  units: 'metric',
  style: 'dots',
  shade: 'soft',
  names: true,
  borders: true,
  lights: false,
  spin: true,
  roads: true,
  cover: false,
  flow: true,
  flowAll: false,
  strength: 0.63,
}

export const useWeather = create<WeatherState>()(() => ({
  time: 0,
  playing: false,
  speed: 1,
  model: 'ecmwf',
  layer: 'temp',
  live: [],
  planes: { kinds: [], query: '' },
  radarLoop: false,
  own: [],
  saved: [],
  flat: false,
  settings: DEFAULTS,
}))

export const set = useWeather.setState

/**
 * 창 안의 글과 그래프가 읽는 시각. 재생 중에는 매 프레임 다시 그리지 않게 예보 30분마다만 바뀜
 */
export const usePanelTime = () =>
  useWeather((s) =>
    s.playing ? Math.round(s.time / 1_800_000) * 1_800_000 : s.time,
  )

export function changeSettings(change: Partial<Settings>) {
  const settings = { ...useWeather.getState().settings, ...change }
  set({ settings })
  try {
    window.localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {
    // 저장이 막혀도 이번 화면에서는 바뀐 대로 씀
  }
}

/** 지금과 가장 가까운, 모델이 계산한 시각 */
export function nowStep(meta: Meta): number {
  const gap = (step: number) =>
    Math.abs(startOf(meta) + step * 3_600_000 - Date.now())
  return (
    startOf(meta) +
    meta.steps.reduce((a, b) => (gap(b) < gap(a) ? b : a)) * 3_600_000
  )
}

/** 저장해 둔 설정. 모르는 값은 버리고 기본값을 씀 */
export function restoreSettings() {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '{}')
    if (typeof saved !== 'object' || saved === null) return
    const pick = <TKey extends keyof Settings>(
      key: TKey,
      allowed: readonly Settings[TKey][],
    ) => {
      const value: unknown = Reflect.get(saved, key)
      return allowed.find((item) => item === value) ?? DEFAULTS[key]
    }
    const flags = [true, false]
    const strength: unknown = Reflect.get(saved, 'strength')
    set({
      settings: {
        units: pick('units', ['metric', 'uk', 'us']),
        style: pick('style', ['dots', 'natural', 'dark']),
        shade: pick('shade', ['real', 'soft', 'day']),
        names: pick('names', flags),
        borders: pick('borders', flags),
        lights: pick('lights', flags),
        spin: pick('spin', flags),
        roads: pick('roads', flags),
        cover: pick('cover', flags),
        flow: pick('flow', flags),
        flowAll: pick('flowAll', flags),
        strength:
          typeof strength === 'number' && strength >= 0.2 && strength <= 1
            ? strength
            : DEFAULTS.strength,
      },
    })
  } catch {
    // 저장값이 깨졌으면 기본값
  }
}

const SAVED = 'terranova:weather-places'
const savedSchema = type({
  lat: '-90 <= number <= 90',
  lon: 'number',
  'name?': { ko: 'string', en: 'string' },
  'country?': 'string',
  'zone?': 'string',
  'away?': 'number',
}).array()

/** 즐겨찾기에 둔 자리. 저장값이 깨졌으면 빈 목록 */
function readSaved(): readonly Place[] {
  try {
    const list = savedSchema(
      JSON.parse(window.localStorage.getItem(SAVED) ?? '[]'),
    )
    return list instanceof type.errors ? [] : list
  } catch {
    return []
  }
}
export const restoreSaved = () => set({ saved: readSaved() })
export function toggleSaved(place: Place) {
  const list = readSaved()
  const rest = list.filter(
    (item) => item.lat !== place.lat || item.lon !== place.lon,
  )
  // 가장 최근 것이 앞에. 열두 곳까지
  const next = rest.length < list.length ? rest : [place, ...rest].slice(0, 12)
  try {
    window.localStorage.setItem(SAVED, JSON.stringify(next))
  } catch {
    // 저장이 막히면 이번 화면에서만 바뀜
  }
  set({ saved: next })
}
