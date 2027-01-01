// 켜 둔 '지금' 자료를 받아 지구본에 올리고, 눌렀을 때 읽을 말을 만듭니다.

import { useEffect, useMemo } from 'react'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { http } from '@/shared/api'
import type { LatLon } from '@/shared/lib'
import type { Source } from '../api/load'
import {
  cyclonesQuery,
  firesQuery,
  orbitsQuery,
  quakesQuery,
} from '../api/queries'
import type { Live } from '../model/layers'
import { satellitePlace } from '../model/sky'
import { useWeather } from '../model/store'
import { useT } from './i18n'
import type { Dot } from './globe/live'
import type { WeatherGlobe } from './globe/WeatherGlobe'
import { useClock } from './panel/clock'

/** 자료를 아직 못 정했을 때 질의 모양만 맞추는 빈 것(받지 않음) */
const NONE: Source = {
  base: '',
  sample: true,
  meta: { run: '', steps: [0, 1], layers: {}, points: [], credit: '' },
}
const EARTH_KM = 6371

const auroraQuery = (base: string) =>
  queryOptions({
    queryKey: ['weather', base, 'aurora'],
    queryFn: async () =>
      new Uint8Array(await http.get(`${base}aurora.u8`).arrayBuffer()),
    staleTime: Infinity,
    retry: false,
  })

export interface LiveItem extends LatLon {
  /** 화면에 늘 이름표를 다는 것(태풍·우주 정거장) */
  tag?: string
  title: string
  note: string
  /** 지구 중심에서의 거리(지구 반지름 = 1). 없으면 땅 위 */
  radius?: number
}

export function useLive(
  source: Source | undefined,
  globe: () => WeatherGlobe | undefined,
) {
  const { t } = useT()
  const live = useWeather((s) => s.live)
  const clock = useClock()
  const from = source ?? NONE
  const on = (id: Live) => Boolean(source) && live.includes(id)
  const [showQuakes, showFires, showStorms, showOrbits, showAurora] = [
    on('quakes'),
    on('fires'),
    on('cyclones'),
    on('satellites'),
    on('aurora'),
  ]
  const quakes = useQuery({ ...quakesQuery(from), enabled: showQuakes })
  const fires = useQuery({ ...firesQuery(from), enabled: showFires })
  const storms = useQuery({ ...cyclonesQuery(from), enabled: showStorms })
  const orbits = useQuery({ ...orbitsQuery(from), enabled: showOrbits })
  const aurora = useQuery({ ...auroraQuery(from.base), enabled: showAurora })

  useEffect(() => {
    const layers = globe()?.live
    if (!layers) return
    const pixel = Math.min(2, window.devicePixelRatio || 1)
    const now = Date.now() / 1000
    layers.setQuakes(
      showQuakes
        ? quakes.data?.map(([lat, lon, size, , seconds]): Dot => {
            // 새 지진은 밝은 노랑, 이레 지난 것은 어두운 붉은색
            const fresh = Math.max(0, 1 - (now - seconds) / (7 * 86_400))
            return {
              lat,
              lon,
              size: 7 + Math.max(0, size - 2.5) ** 1.5 * 5,
              colour: [1, 0.35 + 0.5 * fresh, 0.25 + 0.1 * fresh],
            }
          })
        : undefined,
      pixel,
    )
    layers.setFires(
      showFires
        ? fires.data?.map(([lat, lon, heat]): Dot => ({
            lat,
            lon,
            size: 5 + Math.min(9, Math.sqrt(heat) * 0.5),
            colour: [1, 0.45, 0.12],
          }))
        : undefined,
      pixel,
    )
    layers.setSatellites(showOrbits ? orbits.data : undefined, pixel)
    layers.setAurora(showAurora ? aurora.data : undefined)
  }, [
    globe,
    showQuakes,
    showFires,
    showOrbits,
    showAurora,
    quakes.data,
    fires.data,
    orbits.data,
    aurora.data,
  ])

  const items = useMemo((): LiveItem[] => {
    const join = (...parts: (string | number | false | null)[]) =>
      parts.filter(Boolean).join(' · ')
    return [
      ...(showStorms ? (storms.data ?? []) : []).map(
        ([lat, lon, name, level, wind, seconds]): LiveItem => ({
          lat,
          lon,
          tag: name ?? t('live.cyclone'),
          title: name ?? t('live.cyclone'),
          note: join(
            wind && t('live.wind', { n: wind }),
            level && t('live.level', { n: level }),
            clock.full(seconds * 1000),
          ),
        }),
      ),
      ...(showQuakes ? (quakes.data ?? []) : []).map(
        ([lat, lon, size, depth, seconds, place]): LiveItem => ({
          lat,
          lon,
          title: t('live.quake', { n: size.toFixed(1) }),
          note: join(
            place,
            t('live.depth', { n: Math.round(depth) }),
            clock.full(seconds * 1000),
          ),
        }),
      ),
    ]
  }, [showStorms, showQuakes, storms.data, quakes.data, t, clock])

  /** 지금 자리의 위성. 움직이므로 부를 때마다 계산 */
  const satellites = (time: number): LiveItem[] =>
    (showOrbits ? (orbits.data ?? []) : []).map((row) => {
      const { lat, lon, height } = satellitePlace(row, time)
      return {
        lat,
        lon,
        radius: 1 + height / EARTH_KM,
        tag: /^ISS \(Z|^CSS \(T/.test(row[0])
          ? row[0].replace(/\s*\(.*/, '')
          : undefined,
        title: row[0],
        note: t('live.height', { n: Math.round(height) }),
      }
    })

  return {
    items,
    satellites,
    failed:
      (showStorms && storms.isError) ||
      (showQuakes && quakes.isError) ||
      (showFires && fires.isError) ||
      (showOrbits && orbits.isError) ||
      (showAurora && aurora.isError),
    calm: showStorms && storms.data?.length === 0,
  }
}
