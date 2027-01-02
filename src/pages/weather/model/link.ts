// 공유 주소: 보고 있는 자리·층·시각을 주소에 담고, 열 때 되살립니다. 값은 모두 다시 검사합니다.

import type { LatLon } from '@/shared/lib'
import { MODELS } from './data'
import type { Model } from './data'
import { LAYERS, LIVE, OVERLAYS } from './layers'
import type { Live } from './layers'

export interface Shared {
  place?: LatLon
  layer?: string
  overlay?: string
  model?: Model
  live?: readonly Live[]
  time?: number
  flat?: boolean
}

export function toLink(href: string, state: Shared): string {
  const url = new URL(href)
  url.search = ''
  url.hash = ''
  const { place, layer, overlay, model, live, time, flat } = state
  if (place)
    url.searchParams.set(
      'at',
      `${place.lat.toFixed(3)},${place.lon.toFixed(3)}`,
    )
  if (layer) url.searchParams.set('layer', layer)
  if (overlay) url.searchParams.set('over', overlay)
  if (model && model !== 'ecmwf') url.searchParams.set('model', model)
  if (live?.length) url.searchParams.set('live', live.join('.'))
  // 분까지만: 2027-01-02T03:00Z
  if (time)
    url.searchParams.set(
      'time',
      `${new Date(time).toISOString().slice(0, 16)}Z`,
    )
  if (flat) url.searchParams.set('map', 'flat')
  return url.href.replaceAll('%2C', ',').replaceAll('%3A', ':')
}

export function fromLink(search: string): Shared {
  const query = new URLSearchParams(search)
  const found: Shared = {}
  const at = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(query.get('at') ?? '')
  const [lat, lon] = at ? [Number(at[1]), Number(at[2])] : [NaN, NaN]
  if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) found.place = { lat, lon }
  const layer = LAYERS.find((one) => one.id === query.get('layer'))
  if (layer) found.layer = layer.id
  const overlay = OVERLAYS.find((id) => id === query.get('over'))
  if (overlay) found.overlay = overlay
  const model = MODELS.find((id) => id === query.get('model'))
  if (model && model !== 'ecmwf') found.model = model
  const wanted = query.get('live')?.split('.') ?? []
  const live = LIVE.filter((id) => wanted.includes(id))
  if (live.length) found.live = live
  const time = Date.parse(query.get('time') ?? '')
  if (Number.isFinite(time)) found.time = time
  if (query.get('map') === 'flat') found.flat = true
  return found
}
