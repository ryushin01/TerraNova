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
  starlinkQuery,
  volcanoesQuery,
} from '../api/queries'
import type { Live } from '../model/layers'
import type { Alert, Cam, Plane } from '../model/now'
import { satelliteName, satellitePlace } from '../model/sky'
import type { OrbitRow } from '../model/sky'
import { useWeather } from '../model/store'
import { coordinates } from '../model/units'
import { useT } from './i18n'
import { NONE } from './LiveList'
import type { Dot, Way } from './globe/live'
import type { WeatherGlobe } from './globe/WeatherGlobe'
import { useClock } from './panel/clock'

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
  plane?: Plane
  cam?: Cam
  alerts?: readonly Alert[]
}

export function useLive(
  source: Source | undefined,
  globe: () => WeatherGlobe | undefined,
  /** 고른 비행기의 길 */
  path: readonly Way[],
) {
  const { t, pick } = useT()
  const live = useWeather((s) => s.live)
  const clock = useClock()
  const from = source ?? NONE
  const on = (id: Live) => Boolean(source) && live.includes(id)
  const own = useWeather((s) => s.own)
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
  const swarm = useQuery({ ...starlinkQuery(from), enabled: showOrbits })
  const volcanoes = useQuery({ ...volcanoesQuery(from), enabled: showQuakes })
  const clouds = on('clouds') ? from.meta.clouds : undefined
  const noClouds = on('clouds') && !clouds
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
    layers.setSwarm(showOrbits ? swarm.data : undefined, pixel)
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
    swarm.data,
    aurora.data,
  ])
  useEffect(() => {
    globe()
      ?.live.setClouds(clouds?.map((_, i) => `${from.base}clouds/${i}.webp`))
      // 그림이 끊기면 구름만 비고 나머지는 그대로
      .catch(() => {})
  }, [globe, clouds, from.base])
  // 태풍의 길과 내가 올린 점·선
  useEffect(() => {
    const layers = globe()?.live
    if (!layers) return
    const ways: Way[] = [
      ...path,
      ...own.flatMap((layer) =>
        layer.ways.map((points): Way => ({ points, colour: [1, 0.88, 0.54] })),
      ),
    ]
    for (const [lat, lon, , , , , track] of (showStorms && storms.data) || []) {
      const points = track.map(([y, x]) => ({ lat: y, lon: x }))
      // 지금 자리와 가장 가까운 점에서 지나온 길과 예보를 가름
      const away = points.map((at) => Math.hypot(at.lat - lat, at.lon - lon))
      const now = away.indexOf(Math.min(...away))
      ways.push(
        { points: points.slice(0, now + 1), colour: [1, 0.45, 0.35] },
        { points: points.slice(now), colour: [1, 0.72, 0.62], dashed: true },
      )
    }
    const dots: Dot[] = [
      ...own.flatMap((layer) =>
        layer.points.map((at) => ({
          ...at,
          size: 9,
          colour: [1, 0.88, 0.54] as const,
        })),
      ),
      ...((showQuakes && volcanoes.data) || []).map(([lat, lon]) => ({
        lat,
        lon,
        size: 13,
        colour: [1, 0.5, 0.2] as const,
      })),
    ]
    layers.setOwn(dots, ways, Math.min(2, window.devicePixelRatio || 1))
  }, [globe, path, own, showStorms, storms.data, showQuakes, volcanoes.data])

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
      ...(showQuakes ? (volcanoes.data ?? []) : []).map(
        ([lat, lon, name, colour, seconds]): LiveItem => ({
          lat,
          lon,
          title: t('live.volcano', { name }),
          note: join(
            t('live.alert', { c: colour }),
            clock.full(seconds * 1000),
          ),
        }),
      ),
      ...own.flatMap((layer) =>
        layer.points.map((at): LiveItem => ({
          lat: at.lat,
          lon: at.lon,
          title: at.name ?? layer.name,
          note: coordinates(at),
        })),
      ),
    ]
  }, [
    showStorms,
    showQuakes,
    storms.data,
    quakes.data,
    volcanoes.data,
    own,
    t,
    clock,
  ])

  /** 지금 자리의 위성. 움직이므로 부를 때마다 계산 */
  const spot = (rows: readonly OrbitRow[], time: number): LiveItem[] =>
    rows.map((row) => {
      const { lat, lon, height } = satellitePlace(row, time)
      return {
        lat,
        lon,
        radius: 1 + height / EARTH_KM,
        tag: /^ISS \(Z|^CSS \(T/.test(row[0])
          ? row[0].startsWith('ISS')
            ? 'ISS'
            : pick({ ko: '톈궁', en: 'Tiangong' })
          : undefined,
        title: pick(satelliteName(row[0])),
        note: t('live.height', { n: Math.round(height) }),
      }
    })

  const satellites = (time: number) =>
    spot((showOrbits && orbits.data) || [], time)
  /** 스타링크까지 모두. 눌렀을 때만 계산 */
  const everySatellite = (time: number) =>
    spot(
      showOrbits ? [...(orbits.data ?? []), ...(swarm.data ?? [])] : [],
      time,
    )

  return {
    items,
    satellites,
    everySatellite,
    /** 위성 구름을 찍은 시각(오래된 것부터) */
    clouds: clouds && [...clouds].reverse(),
    failed:
      noClouds ||
      (showStorms && storms.isError) ||
      (showQuakes && quakes.isError) ||
      (showFires && fires.isError) ||
      (showOrbits && orbits.isError) ||
      (showAurora && aurora.isError),
    calm: showStorms && storms.data?.length === 0,
  }
}
