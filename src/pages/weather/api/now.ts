// 몇 분마다 새로 오는 자료의 질의. 열쇠가 필요하거나 브라우저가 바로 부를 수 없는 것은 우리 중계 서버(relay/)를 거칩니다.

import { queryOptions } from '@tanstack/react-query'
import { type } from 'arktype'
import { http } from '@/shared/api'
import type { LatLon } from '@/shared/lib'
import {
  parseAlerts,
  parseCam,
  parseCams,
  parsePlanes,
  parseRadar,
  parseRoute,
  readSparks,
} from '../model/now'
import type { Cam, Spark } from '../model/now'
import { parseModels } from '../model/live'
import { parseRecent } from '../model/normals'

const RELAY = 'https://terranova-relay.ryushin01.workers.dev/'
const MINUTE = 60_000

const live = <T>(
  name: string,
  load: (signal: AbortSignal) => Promise<T>,
  minutes: number,
) =>
  queryOptions({
    queryKey: ['weather', 'now', name],
    queryFn: ({ signal }) => load(signal),
    staleTime: minutes * MINUTE,
    refetchInterval: minutes * MINUTE,
    retry: 1,
  })

export const planesQuery = live(
  'planes',
  async (signal) =>
    parsePlanes(await http.get(`${RELAY}planes`, { signal }).json()),
  4,
)
export const alertsQuery = live(
  'alerts',
  async (signal) =>
    parseAlerts(
      await http.get(`${RELAY}alerts`, { signal, timeout: 30_000 }).json(),
    ),
  15,
)
export const radarQuery = live(
  'radar',
  async (signal) =>
    parseRadar(
      await http
        .get('https://api.rainviewer.com/public/weather-maps.json', { signal })
        .json(),
    ),
  10,
)

/** 번개: NOAA(아시아 동쪽~대서양)와 EUMETSAT(유럽·아프리카)의 투명한 그림에서 자리를 읽음 */
const NOAA =
  'https://nowcoast.noaa.gov/geoserver/lightning_detection/ows?service=WMS&version=1.3.0&request=GetMap&layers=ldn_lightning_strike_density'
const EUMETSAT =
  'https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.3.0&request=GetMap&layers=mtg_fd:li_afa'
const SKIES = [
  { root: NOAA, west: 110, east: 180, south: -25, north: 80 },
  { root: NOAA, west: -180, east: -60, south: -25, north: 80 },
  { root: EUMETSAT, west: -60, east: 60, south: -60, north: 60 },
] as const
const STEP = 0.1
async function sparksIn(
  { root, west, east, south, north }: (typeof SKIES)[number],
  signal: AbortSignal,
): Promise<Spark[]> {
  const width = Math.round((east - west) / STEP)
  const height = Math.round((north - south) / STEP)
  const query = `&styles=&crs=EPSG:4326&bbox=${south},${west},${north},${east}&width=${width}&height=${height}&format=image/png&transparent=true`
  const image = await createImageBitmap(
    await http.get(root + query, { signal, timeout: 30_000 }).blob(),
  )
  const canvas = new OffscreenCanvas(width, height)
  const pen = canvas.getContext('2d')
  if (!pen) return []
  pen.drawImage(image, 0, 0)
  return readSparks(pen.getImageData(0, 0, width, height).data, width, {
    west,
    north,
    step: STEP,
  })
}
export const sparksQuery = live(
  'lightning',
  async (signal) => {
    // 한 곳이 쉬어도 나머지는 보임
    const parts = await Promise.allSettled(
      SKIES.map((sky) => sparksIn(sky, signal)),
    )
    const good = parts.flatMap((part) =>
      part.status === 'fulfilled' ? [part.value] : [],
    )
    if (!good.length) throw new Error('번개 자료를 받지 못함')
    return good.flat()
  },
  5,
)

/** 대륙마다 가장 많이 보는 카메라 */
const CONTINENTS = ['AS', 'EU', 'NA', 'SA', 'AF', 'OC'] as const
const join = (lists: Cam[][]) => [
  ...new Map(lists.flat().map((cam) => [cam.id, cam])).values(),
]
export const camsQuery = live(
  'cams',
  async (signal) => {
    const parts = await Promise.allSettled(
      CONTINENTS.flatMap((continent) =>
        [0, 50, 100].map(async (offset) =>
          parseCams(
            await http
              .get(`${RELAY}cams`, {
                searchParams: { continent, offset },
                signal,
              })
              .json(),
          ),
        ),
      ),
    )
    const good = parts.flatMap((part) =>
      part.status === 'fulfilled' ? [part.value] : [],
    )
    if (!good.length) throw new Error('웹캠 자료를 받지 못함')
    return join(good)
  },
  120,
)
/** 다가갔을 때 보고 있는 곳 둘레 250km의 카메라 */
export const camsNearQuery = (at: LatLon) => {
  const lat = Math.round(at.lat)
  const lon = Math.round(at.lon)
  return queryOptions({
    queryKey: ['weather', 'now', 'cams', lat, lon],
    queryFn: async ({ signal }) =>
      parseCams(
        await http
          .get(`${RELAY}cams`, { searchParams: { lat, lon }, signal })
          .json(),
      ),
    staleTime: 120 * MINUTE,
    retry: false,
  })
}
/** 카메라 하나의 지금 그림. 그림 주소가 10분이면 끝나 다시 받음 */
export const camQuery = (id: number) =>
  queryOptions({
    queryKey: ['weather', 'now', 'cam', id],
    queryFn: async ({ signal }) =>
      parseCam(await http.get(`${RELAY}cam/${id}`, { signal }).json()) ?? null,
    staleTime: 5 * MINUTE,
    retry: 1,
  })

/** 편명으로 찾은 출발지와 도착지. 모르는 편이면 빈 값 */
export const routeQuery = (call: string) =>
  queryOptions({
    queryKey: ['weather', 'now', 'route', call],
    queryFn: async ({ signal }) => {
      const response = await http.get(`${RELAY}route/${call}`, {
        signal,
        throwHttpErrors: false,
      })
      return response.ok ? parseRoute(await response.json()) : null
    },
    staleTime: Infinity,
    retry: false,
  })

// ── 배포 때 받아 둔 도시에서 먼 자리: 모델 비교와 지난 날들을 그 자리에서 바로 물어봄(Open-Meteo, 열쇠 없이) ──

const MODELS = ['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless'] as const
const ask = (at: LatLon, more: Record<string, string>, signal: AbortSignal) =>
  http
    .get('https://api.open-meteo.com/v1/forecast', {
      searchParams: {
        latitude: at.lat.toFixed(2),
        longitude: at.lon.toFixed(2),
        ...more,
      },
      signal,
    })
    .json()
const series = type({ '[string]': type('number | null | string').array() })
const answer = type({ 'hourly?': series, 'daily?': series })
const numbers = (list: readonly (number | string | null)[] = []) =>
  list.map((value) => (typeof value === 'number' ? value : null))

export const spotModelsQuery = (at: LatLon) =>
  queryOptions({
    queryKey: ['weather', 'spot', 'models', at.lat, at.lon],
    queryFn: async ({ signal }) => {
      const data = answer(
        await ask(
          at,
          {
            hourly: 'temperature_2m,precipitation',
            models: MODELS.join(),
            forecast_days: '7',
            temporal_resolution: 'hourly_3',
          },
          signal,
        ),
      )
      if (data instanceof type.errors || !data.hourly) return null
      const { hourly } = data
      return (
        parseModels({
          times: hourly.time,
          cities: {
            [`${at.lat},${at.lon}`]: MODELS.map((model) => [
              numbers(hourly[`temperature_2m_${model}`]),
              numbers(hourly[`precipitation_${model}`]),
            ]),
          },
        }) ?? null
      )
    },
    staleTime: 60 * MINUTE,
    retry: false,
  })
export const spotRecentQuery = (at: LatLon) =>
  queryOptions({
    queryKey: ['weather', 'spot', 'recent', at.lat, at.lon],
    queryFn: async ({ signal }) => {
      const data = answer(
        await ask(
          at,
          {
            daily: 'temperature_2m_max,temperature_2m_min',
            timezone: 'auto',
            past_days: '45',
            forecast_days: '1',
          },
          signal,
        ),
      )
      if (data instanceof type.errors || !data.daily) return null
      const { daily } = data
      // 오늘은 아직 끝나지 않아 뺌
      return parseRecent({
        first: daily.time[0],
        cities: {
          [`${at.lat},${at.lon}`]: ['max', 'min'].map((side) =>
            numbers(daily[`temperature_2m_${side}`]).slice(0, 45),
          ),
        },
      })
    },
    staleTime: 60 * MINUTE,
    retry: false,
  })
