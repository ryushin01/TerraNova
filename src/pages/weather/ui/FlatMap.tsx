// 평면 격자 지도: 앞으로 24시간을 네모 칸의 세기로. 지구본과 같은 자리에서 열리고, 칸을 누르면 그 자리의 날씨가 열립니다.

import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { numberLocale } from '@/shared/i18n'
import type { LatLon } from '@/shared/lib'
import type { Source } from '../api/load'
import { modelFramesQuery } from '../api/queries'
import { MODELS, hoursAt } from '../model/data'
import type { FrameInfo } from '../model/data'
import {
  GRID_HEIGHT,
  GRID_WIDTH,
  average,
  gather,
  toLat,
  toY,
} from '../model/grid'
import type { GridKind } from '../model/grid'
import type { Places } from '../model/places'
import { set, useWeather } from '../model/store'
import { useT } from './i18n'
import { Icon } from './icons'
import { loadBitmap } from './globe/frames'
import css from './weather.module.css'

const KINDS = ['rain', 'snow', 'wind', 'change'] as const
const SOURCE = {
  rain: 'rain',
  snow: 'snow',
  wind: 'gust',
  change: 'temp',
} as const

// 세기 0부터 10까지의 색. 잔잔한 칸은 바탕에 묻히고 센 칸만 떠오름
const RAMP =
  '#16294a #1f4a7a #2f7fc4 #35a5c4 #3fc4b4 #8fd48a #f0d54f #f4a93f #ee7b43 #e04a62 #d14be0'.split(
    ' ',
  )
const mix = (from: string, to: string, share: number) =>
  `rgb(${[1, 3, 5]
    .map((i) => {
      const a = Number.parseInt(from.slice(i, i + 2), 16)
      return Math.round(
        a + (Number.parseInt(to.slice(i, i + 2), 16) - a) * share,
      )
    })
    .join(' ')})`
/** 표에 미리 만들어 둔 색: 0.1 간격 */
const SHADES = Array.from({ length: 101 }, (_, i) => {
  const at = Math.min(9.999, i / 10)
  const full = mix(RAMP[Math.floor(at)], RAMP[Math.floor(at) + 1], at % 1)
  const strength = Math.min(0.85, 0.1 + at * 0.095)
  return full.replace(')', ` / ${strength.toFixed(2)})`)
})
const COLD = ['#2b4fb8', '#3f86dc', '#6fbfe8', '#1b2a44']
const WARM = ['#1b2a44', '#eab765', '#ea7a45', '#cc3b45']

/** 칸의 색. 비·눈·바람은 세기 0~10, 기온 변화는 −12~+12도 */
function colour(kind: GridKind, value: number): string | undefined {
  if (kind !== 'change')
    return value < 0.35
      ? undefined
      : SHADES[Math.min(100, Math.round(value * 10))]
  if (Math.abs(value) < 0.7) return undefined
  const step = Math.min(3, Math.floor(Math.abs(value) / 4) + 1)
  return value < 0 ? COLD[3 - step] : WARM[step]
}

/** 밝기 그림을 0.5도 격자의 값으로 */
async function readGrid(url: string, low: number, high: number, curve: number) {
  const image = await loadBitmap(url, false)
  const canvas = document.createElement('canvas')
  canvas.width = GRID_WIDTH
  canvas.height = GRID_HEIGHT
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('그림을 읽을 수 없습니다')
  context.drawImage(image, 0, 0, GRID_WIDTH, GRID_HEIGHT)
  const { data } = context.getImageData(0, 0, GRID_WIDTH, GRID_HEIGHT)
  return Float32Array.from(
    { length: GRID_WIDTH * GRID_HEIGHT },
    (_, i) => low + (high - low) * (data[i * 4] / 255) ** (1 / curve),
  )
}

export function FlatMap({
  source,
  places,
  lines,
  start,
  onPick,
  onLocate,
}: {
  source: Source
  places?: Places
  lines?: ArrayBuffer
  /** 지구본이 보던 곳에서 이어 시작 */
  start: () => { lat: number; lon: number; distance: number } | undefined
  onPick: (at: LatLon) => void
  onLocate: () => void
}) {
  const { t, locale } = useT()
  const queryClient = useQueryClient()
  const [kind, setKind] = useState<GridKind>('rain')
  // 어느 자료까지 읽었는지. 지금 고른 것과 다르면 받는 중
  const [done, setDone] = useState<{ key: string; ok: boolean }>()
  const time = useWeather((s) => s.time)
  const place = useWeather((s) => s.place)
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const grid = useRef<Float32Array>(undefined)
  // scale: 경도 360도가 차지하는 픽셀
  const view = useRef({ x: 127 / 180, y: toY(37.5), scale: 9000 })
  useEffect(() => {
    const from = start()
    if (from)
      view.current = {
        x: from.lon / 180,
        y: toY(Math.max(-70, Math.min(70, from.lat))),
        scale: Math.min(18_000, 26_000 / Math.max(0.35, from.distance - 1)),
      }
  }, [start])
  const drawn = useRef(0)
  const { meta, base } = source
  const info = meta.layers[SOURCE[kind]]
  const hours = Math.min(
    Math.max(0, hoursAt(meta, time)),
    meta.steps[meta.steps.length - 1] - 24,
  )
  // 3시간 안에서 시각을 움직이는 동안에는 다시 받지 않음
  const first = [...info.steps].reverse().find((step) => step <= hours) ?? 0

  const wanted = `${kind}${first}`
  const state = done?.key !== wanted ? 'loading' : done.ok ? 'ready' : 'failed'
  const draw = useRef(() => {})
  useEffect(() => {
    draw.current = () => {
      const element = canvas.current
      const context = element?.getContext('2d')
      if (!element || !context || !root.current) return
      const pixel = Math.min(2, window.devicePixelRatio || 1)
      const width = root.current.clientWidth
      const height = root.current.clientHeight
      if (
        element.width !== width * pixel ||
        element.height !== height * pixel
      ) {
        element.width = width * pixel
        element.height = height * pixel
      }
      const { x, y, scale } = view.current
      const half = scale / 2
      const toX = (lon: number) => width / 2 + (lon / 180 - x) * half
      const toTop = (lat: number) => height / 2 - (toY(lat) - y) * half
      context.setTransform(pixel, 0, 0, pixel, 0, 0)
      context.fillStyle = '#060b16'
      context.fillRect(0, 0, width, height)
      const west = (x - width / scale) * 180
      const east = (x + width / scale) * 180
      const north = Math.min(85, toLat(y + height / scale))
      const south = Math.max(-85, toLat(y - height / scale))
      // 멀리서 보면 칸을 묶어 너무 잘지 않게
      const group = scale < 1800 ? 4 : scale < 3600 ? 2 : 1
      const size = group / 2
      const values = grid.current
      if (values)
        for (
          let lat = Math.floor((90 - north) / size) * size;
          lat < 90 - south;
          lat += size
        ) {
          const top = toTop(90 - lat)
          const bottom = toTop(90 - lat - size)
          const row = Math.round(lat * 2)
          for (
            let lon = Math.floor((west + 180) / size) * size;
            lon < east + 180;
            lon += size
          ) {
            const column = ((Math.round(lon * 2) % 720) + 720) % 720
            let value = 0
            for (let j = 0; j < group; j++)
              for (let i = 0; i < group; i++) {
                const one =
                  values[
                    Math.min(359, row + j) * GRID_WIDTH + ((column + i) % 720)
                  ]
                if (Math.abs(one) > Math.abs(value)) value = one
              }
            const left = toX(lon - 180)
            const right = toX(lon - 180 + size)
            context.fillStyle = '#0a1222'
            context.fillRect(left, top, right - left - 0.8, bottom - top - 0.8)
            const tint = colour(kind, value)
            if (!tint) continue
            context.fillStyle = tint
            context.fillRect(left, top, right - left - 0.8, bottom - top - 0.8)
          }
        }
      // 해안선과 국경: 날짜 변경선 너머까지 이어 보이게 세 번
      if (lines) {
        const data = new Int16Array(lines)
        for (const kindOf of [1, 0]) {
          context.beginPath()
          for (const turn of [-360, 0, 360]) {
            if (turn + 180 < west || turn - 180 > east) continue
            for (let at = 0; at < data.length;) {
              const type = data[at]
              const count = data[at + 1]
              at += 2
              if ((type === 1 ? 1 : 0) === kindOf) {
                let pen = false
                for (let i = 0; i < count; i++) {
                  const lon = (data[at + i * 2] / 32767) * 180 + turn
                  const lat = (data[at + i * 2 + 1] / 32767) * 180
                  const seen =
                    lon > west - 4 &&
                    lon < east + 4 &&
                    lat < north + 4 &&
                    lat > south - 4
                  if (seen) {
                    if (pen) context.lineTo(toX(lon), toTop(lat))
                    else context.moveTo(toX(lon), toTop(lat))
                  }
                  pen = seen
                }
              }
              at += count * 2
            }
          }
          context.strokeStyle = kindOf ? 'rgb(190 210 240 / 45%)' : '#a9c4f2'
          context.lineWidth = kindOf ? 0.8 : 1.2
          context.stroke()
        }
      }
      // 도시: 큰 곳부터 겹치지 않게
      const taken: [number, number][] = []
      context.textBaseline = 'middle'
      context.font = '600 12px Geist, Paperlogy, sans-serif'
      context.shadowColor = '#000'
      context.shadowBlur = 4
      for (const city of places?.cities ?? []) {
        if (taken.length > (width < 768 ? 18 : 46)) break
        if (city.lat > north || city.lat < south) continue
        const lon = city.lon + Math.round((x * 180 - city.lon) / 360) * 360
        if (lon < west || lon > east) continue
        const left = toX(lon)
        const top = toTop(city.lat)
        if (
          taken.some(
            ([a, b]) => Math.abs(a - left) < 92 && Math.abs(b - top) < 34,
          )
        )
          continue
        taken.push([left, top])
        context.fillStyle = '#fff'
        context.beginPath()
        context.arc(left, top + 9, 2, 0, 7)
        context.fill()
        context.textAlign = 'center'
        context.fillText(city.name[locale], left, top - 3)
      }
      context.shadowBlur = 0
      if (place) {
        const lon = place.lon + Math.round((x * 180 - place.lon) / 360) * 360
        context.strokeStyle = '#fff'
        context.lineWidth = 2
        context.beginPath()
        context.arc(toX(lon), toTop(place.lat), 13, 0, 7)
        context.stroke()
      }
    }
    draw.current()
  }, [kind, lines, places, locale, place, state])

  // 24시간 동안의 그림을 받아 셈
  useEffect(() => {
    let gone = false
    /** 한 모델의 24시간. 평균에 더하는 모델(whole)은 24시간을 다 계산하지 않았으면 오류 */
    const day = async (folder: string, frame: FrameInfo, whole: boolean) => {
      const from = [...frame.steps].reverse().find((step) => step <= first) ?? 0
      const steps = frame.steps.filter(
        (step) => step >= from && step <= first + 24,
      )
      if (whole && steps.at(-1) !== first + 24)
        throw new Error('그 시각이 없음')
      const frames = await Promise.all(
        steps.map(async (step) => {
          const before = frame.steps[frame.steps.indexOf(step) - 1] ?? step
          return {
            values: await readGrid(
              `${folder}f/${SOURCE[kind]}/${step}.webp`,
              frame.low,
              frame.high,
              frame.curve,
            ),
            hours: step === from ? 0 : step - before,
          }
        }),
      )
      return gather(kind, frames)
    }
    const others = MODELS.filter((id) => id !== 'ecmwf').map(async (id) => {
      const { base: folder, layers } = await queryClient.fetchQuery(
        modelFramesQuery(source, id),
      )
      return day(folder, layers[SOURCE[kind]], true)
    })
    // ECMWF는 꼭 있어야 하고, 나머지는 받은 만큼만 함께 평균냄
    Promise.all([day(base, info, false), Promise.allSettled(others)])
      .then(([main, rest]) => {
        if (gone) return
        grid.current = average([
          main,
          ...rest.flatMap((one) =>
            one.status === 'fulfilled' ? [one.value] : [],
          ),
        ])
        setDone({ key: wanted, ok: true })
        draw.current()
      })
      .catch(() => {
        if (!gone) setDone({ key: wanted, ok: false })
      })
    return () => {
      gone = true
    }
  }, [kind, first, wanted, base, info, source, queryClient])

  useEffect(() => {
    const element = root.current
    if (!element) return
    const redraw = () => {
      cancelAnimationFrame(drawn.current)
      drawn.current = requestAnimationFrame(() => draw.current())
    }
    const zoom = (by: number, clientX?: number, clientY?: number) => {
      const box = element.getBoundingClientRect()
      const dx =
        (clientX ?? box.left + box.width / 2) - box.left - box.width / 2
      const dy =
        (clientY ?? box.top + box.height / 2) - box.top - box.height / 2
      const now = view.current
      const scale = Math.max(900, Math.min(24_000, now.scale * Math.exp(by)))
      // 가리킨 곳이 그 자리에 머물게
      now.x += dx * (2 / now.scale - 2 / scale)
      now.y -= dy * (2 / now.scale - 2 / scale)
      now.scale = scale
      redraw()
    }
    const pan = (dx: number, dy: number) => {
      const now = view.current
      now.x -= (dx * 2) / now.scale
      now.y = Math.max(-0.95, Math.min(0.95, now.y + (dy * 2) / now.scale))
      redraw()
    }
    const fingers = new Map<number, { x: number; y: number }>()
    let press: { x: number; y: number } | undefined
    const gap = () => {
      const [a, b] = [...fingers.values()]
      return fingers.size === 2 ? Math.hypot(a.x - b.x, a.y - b.y) : 0
    }
    const down = (event: PointerEvent) => {
      element.setPointerCapture(event.pointerId)
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      press =
        fingers.size === 1 ? { x: event.clientX, y: event.clientY } : undefined
    }
    const move = (event: PointerEvent) => {
      const before = fingers.get(event.pointerId)
      if (!before) return
      const was = gap()
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      const is = gap()
      if (was && is) zoom(Math.log(is / was))
      else pan(event.clientX - before.x, event.clientY - before.y)
    }
    const up = (event: PointerEvent) => {
      fingers.delete(event.pointerId)
      if (
        !press ||
        Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6
      )
        return
      press = undefined
      const box = element.getBoundingClientRect()
      const now = view.current
      const lon =
        (now.x + ((event.clientX - box.left - box.width / 2) * 2) / now.scale) *
        180
      onPick({
        lat: toLat(
          now.y - ((event.clientY - box.top - box.height / 2) * 2) / now.scale,
        ),
        lon: ((((lon + 180) % 360) + 360) % 360) - 180,
      })
    }
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      zoom(
        -Math.max(-0.4, Math.min(0.4, event.deltaY * 0.0022)),
        event.clientX,
        event.clientY,
      )
    }
    const key = (event: KeyboardEvent) => {
      const by = {
        ArrowLeft: [80, 0],
        ArrowRight: [-80, 0],
        ArrowUp: [0, 80],
        ArrowDown: [0, -80],
      }[event.key]
      if (by) pan(by[0], by[1])
      else if (event.key === '+' || event.key === '=') zoom(0.3)
      else if (event.key === '-' || event.key === '_') zoom(-0.3)
      else if (event.key === 'Enter')
        onPick({ lat: toLat(view.current.y), lon: view.current.x * 180 })
      else return
      event.preventDefault()
    }
    const observer = new ResizeObserver(redraw)
    observer.observe(element)
    element.addEventListener('pointerdown', down)
    element.addEventListener('pointermove', move)
    element.addEventListener('pointerup', up)
    element.addEventListener('wheel', wheel, { passive: false })
    element.addEventListener('keydown', key)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(drawn.current)
      element.removeEventListener('pointerdown', down)
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerup', up)
      element.removeEventListener('wheel', wheel)
      element.removeEventListener('keydown', key)
    }
  }, [onPick])

  const until = new Date(
    Date.parse(meta.run) + (first + 24) * 3_600_000,
  ).toLocaleString(numberLocale(locale), {
    weekday: 'short',
    hour: '2-digit',
    hourCycle: 'h23',
  })
  return (
    <>
      <div
        ref={root}
        className={css.flat}
        role="group"
        aria-roledescription={t('flat.role')}
        aria-label={t('flat.label')}
        tabIndex={0}
      >
        <canvas ref={canvas} aria-hidden="true" />
      </div>
      <section className={css.flatBar} aria-label={t('layers.flat')} data-ui>
        <p>{t(`flat.${kind}Note`, { d: until })}</p>
        <div className={css.picker}>
          <div
            role="group"
            aria-label={t('flat.pick')}
            className={css.flatKinds}
          >
            {KINDS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === kind}
                onClick={() => setKind(id)}
              >
                {t(`flat.${id}`)}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={css.square}
            data-flat="true"
            data-strong
            aria-label={t('layers.globe')}
            title={t('layers.globe')}
            onClick={() => set({ flat: false })}
          >
            <Icon name="globe" size={22} />
          </button>
        </div>
        <div className={css.key} aria-hidden="true">
          <i
            style={{
              background: `linear-gradient(90deg, ${(kind === 'change'
                ? [...COLD, ...WARM.slice(1)]
                : RAMP
              ).join(', ')})`,
            }}
          />
          <span style={{ left: '1%' }}>{kind === 'change' ? '−12' : 0}</span>
          <span style={{ left: '50%' }}>
            {t(kind === 'change' ? 'flat.degrees' : 'flat.index')}
          </span>
          <b>{kind === 'change' ? '+12°' : 10}</b>
        </div>
      </section>
      <div className={css.flatSay} data-ui>
        <p role="status">
          {state === 'ready'
            ? t('flat.hint')
            : t(state === 'failed' ? 'page.failed' : 'page.loading')}
        </p>
        <button
          type="button"
          aria-label={t('flat.locate')}
          title={t('flat.locate')}
          onClick={onLocate}
        >
          <Icon name="locate" size={18} />
        </button>
      </div>
    </>
  )
}
