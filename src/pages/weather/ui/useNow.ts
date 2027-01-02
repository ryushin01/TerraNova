// 켜 둔 비행기·특보·번개·비 레이더·웹캠을 받아 지구본에 올리고, 누른 곳에 무엇이 있는지 알려 줍니다.

import { useEffect, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { LatLon } from '@/shared/lib'
import {
  alertsQuery,
  camsNearQuery,
  camsQuery,
  planesQuery,
  radarQuery,
  routeQuery,
  sparksQuery,
} from '../api/now'
import { alertsAt, planeAt, wanted } from '../model/now'
import type { Cam, Plane } from '../model/now'
import type { Live } from '../model/layers'
import { useWeather } from '../model/store'
import type { Way } from './globe/live'
import type { WeatherGlobe } from './globe/WeatherGlobe'
import type { LiveItem } from './useLive'

export function useNow(
  ready: boolean,
  globe: () => WeatherGlobe | undefined,
  /** 다가가서 보고 있는 곳. 멀리서 볼 때는 없음 */
  near: LatLon | undefined,
) {
  const live = useWeather((s) => s.live)
  const filter = useWeather((s) => s.planes)
  const loop = useWeather((s) => s.radarLoop)
  const chosen = useWeather((s) => s.plane)
  const on = (id: Live) => ready && live.includes(id)
  const [showPlanes, showAlerts, showSparks, showRadar, showCams] = [
    on('planes'),
    on('alerts'),
    on('lightning'),
    on('radar'),
    on('cams'),
  ]
  const planes = useQuery({ ...planesQuery, enabled: showPlanes })
  const alerts = useQuery({ ...alertsQuery, enabled: showAlerts })
  const sparks = useQuery({ ...sparksQuery, enabled: showSparks })
  const radar = useQuery({ ...radarQuery, enabled: showRadar })
  const cams = useQuery({ ...camsQuery, enabled: showCams })
  const around = useQuery({
    ...camsNearQuery(near ?? { lat: 0, lon: 0 }),
    enabled: showCams && Boolean(near),
  })
  const route = useQuery({
    ...routeQuery(chosen?.call ?? ''),
    enabled: showPlanes && Boolean(chosen?.call),
  })

  const shown = useMemo(
    () =>
      showPlanes
        ? planes.data?.list.filter((plane) =>
            wanted(plane, filter.kinds, filter.query),
          )
        : undefined,
    [showPlanes, planes.data, filter],
  )
  const eyes = useMemo(
    () =>
      showCams
        ? [
            ...new Map(
              [...(cams.data ?? []), ...(around.data ?? [])].map((cam) => [
                cam.id,
                cam,
              ]),
            ).values(),
          ]
        : undefined,
    [showCams, cams.data, around.data],
  )
  useEffect(() => globe()?.live.planes.set(shown), [globe, shown])
  useEffect(
    () => globe()?.live.alerts.set(showAlerts ? alerts.data?.list : undefined),
    [globe, showAlerts, alerts.data],
  )
  useEffect(() => {
    const pixel = Math.min(2, window.devicePixelRatio || 1)
    globe()?.live.setSparks(showSparks ? sparks.data : undefined, pixel)
    globe()?.live.setCams(eyes, pixel)
  }, [globe, showSparks, sparks.data, eyes])
  useEffect(() => {
    globe()
      ?.live.radar.set(showRadar ? radar.data : undefined)
      // 타일이 끊기면 레이더만 비고 나머지는 그대로
      .catch(() => {})
  }, [globe, showRadar, radar.data])
  useEffect(() => {
    const shell = globe()?.live.radar
    if (!shell) return
    shell.looping = loop
    if (loop) shell.replay()
  }, [globe, loop])

  /** 고른 비행기의 길: 온 곳에서 지금까지는 실선, 갈 곳까지는 점선 */
  const path = useMemo((): Way[] => {
    if (!showPlanes || !chosen || !route.data) return []
    const here = planeAt(chosen, chosen.heard)
    const { from, to } = route.data
    return [
      { points: [from, here], colour: [0.62, 0.72, 1] },
      { points: [here, to], colour: [0.62, 0.72, 1], dashed: true },
    ]
  }, [showPlanes, chosen, route.data])

  const item = (at: LatLon, more: { plane?: Plane; cam?: Cam }): LiveItem => ({
    lat: at.lat,
    lon: at.lon,
    title: more.cam?.title ?? more.plane?.call ?? '',
    note: '',
    ...more,
  })
  return {
    path,
    /** 누를 수 있는 점. 비행기는 움직이므로 부를 때 계산 */
    spots: (): LiveItem[] => [
      ...(shown ?? []).map((plane) =>
        item(planeAt(plane, Date.now()), { plane }),
      ),
      ...(eyes ?? []).map((cam) => item(cam, { cam })),
    ],
    /** 그 자리에 걸린 특보 */
    alertsAt: (place: LatLon) =>
      showAlerts ? alertsAt(alerts.data?.list ?? [], place) : [],
    /** 레이더를 아직 받는 중인지 */
    radar: showRadar,
    failed:
      (showPlanes && planes.isError) ||
      (showAlerts && alerts.isError) ||
      (showSparks && sparks.isError) ||
      (showRadar && radar.isError) ||
      (showCams && cams.isError),
  }
}
