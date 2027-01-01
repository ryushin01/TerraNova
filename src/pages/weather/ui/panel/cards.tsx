// 도시 창의 작은 카드와 그림: 나침반, 기압 계기, 해의 길, 달, 그래프.

import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import css from './panel.module.css'

export function Card({
  title,
  icon,
  wide,
  children,
}: {
  title: string
  /** 제목 앞의 작은 그림(장식) */
  icon?: string
  wide?: boolean
  children: ReactNode
}) {
  return (
    <section className={css.card} data-wide={wide}>
      <h3>
        {icon && <span aria-hidden="true">{icon}</span>} {title}
      </h3>
      {children}
    </section>
  )
}

/** 바람이 불어오는 쪽에서 불어 가는 쪽으로 화살표 */
export function Compass({
  from,
  speed,
  unit,
  points,
}: {
  from: number
  speed: string
  unit: string
  points: readonly [string, string, string, string]
}) {
  return (
    <svg viewBox="0 0 92 92" width="92" height="92" aria-hidden="true">
      {Array.from({ length: 48 }, (_, i) => (
        <path
          key={i}
          d={`M46 ${i % 12 === 0 ? 2 : 3.5}V${i % 12 === 0 ? 9 : 7}`}
          stroke="#8ea4c6"
          strokeOpacity={i % 12 === 0 ? 1 : 0.45}
          transform={`rotate(${i * 7.5} 46 46)`}
        />
      ))}
      {points.map((name, i) => (
        <text
          key={i}
          x={46 + Math.sin((i * Math.PI) / 2) * 30}
          y={46 - Math.cos((i * Math.PI) / 2) * 30 + 3}
          fill="#a9bcd9"
          fontSize="8.5"
          textAnchor="middle"
        >
          {name}
        </text>
      ))}
      <g transform={`rotate(${from} 46 46)`} stroke="#fff" strokeWidth="1.8">
        <circle cx="46" cy="10" r="3" fill="#0b1322" />
        <path d="M46 13v16M46 63v14" />
        <path d="M46 86l-4.5-9h9Z" fill="#fff" stroke="none" />
      </g>
      <circle cx="46" cy="46" r="15" fill="#16233c" />
      <text x="46" y="48" fill="#fff" fontSize="13" textAnchor="middle">
        {speed}
      </text>
      <text x="46" y="56" fill="#a9bcd9" fontSize="6" textAnchor="middle">
        {unit}
      </text>
    </svg>
  )
}

/** 980~1045hPa를 270도 호에 */
export function PressureDial({ value }: { value: number }) {
  const id = useId()
  const share = Math.min(1, Math.max(0, (value - 975) / 70))
  const length = 2 * Math.PI * 40 * 0.72
  return (
    <svg viewBox="0 0 100 92" width="112" aria-hidden="true">
      <defs>
        <linearGradient id={id}>
          <stop stopColor="#c9a8ff" />
          <stop offset="1" stopColor="#8fcbff" />
        </linearGradient>
      </defs>
      {[1, share].map((part, i) => (
        <circle
          key={i}
          cx="50"
          cy="50"
          r="40"
          fill="none"
          stroke={i ? `url(#${CSS.escape(id)})` : 'rgb(150 190 255 / 18%)'}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${length * part} 400`}
          transform="rotate(140.4 50 50)"
        />
      ))}
      <text x="50" y="52" fill="#fff" fontSize="17" textAnchor="middle">
        {Math.round(value)}
      </text>
      <text x="50" y="64" fill="#a9bcd9" fontSize="8" textAnchor="middle">
        hPa
      </text>
    </svg>
  )
}

/** 하루 해의 높이. 지평선 아래는 흐리게, 지금 자리에 점 */
export function SunPath({
  heights,
  now,
}: {
  heights: readonly number[]
  now: number
}) {
  const top = Math.max(20, ...heights)
  const x = (i: number) => (i / (heights.length - 1)) * 360
  const y = (high: number) => 128 - (Math.max(-9, high) / top) * 112
  const line = heights
    .map(
      (high, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(high).toFixed(1)}`,
    )
    .join('')
  const at = now * (heights.length - 1)
  const low = Math.floor(at)
  const high =
    heights[low] +
    ((heights[low + 1] ?? heights[low]) - heights[low]) * (at - low)
  const id = useId()
  return (
    <svg viewBox="-6 0 372 146" className={css.sunPath} aria-hidden="true">
      <clipPath id={id}>
        <rect x="-6" y="0" width="372" height="128" />
      </clipPath>
      <path d={line} fill="none" stroke="#3b4a68" strokeWidth="2.4" />
      <path
        d={line}
        fill="none"
        stroke="#ffd65c"
        strokeWidth="3.4"
        clipPath={`url(#${CSS.escape(id)})`}
      />
      <path
        d="M0 128h360"
        stroke="#46597e"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle
        cx={x(at)}
        // 밤에는 지평선 위에 흐린 점으로
        cy={Math.min(128, y(high))}
        r="8"
        fill={high > -0.8 ? '#ffd65c' : '#6d82a8'}
        stroke="#0b1322"
        strokeWidth="2"
      />
    </svg>
  )
}

/** 달: 밝은 쪽의 경계가 타원이라, 반원과 타원을 이어 그림 */
export function MoonShape({
  lit,
  waxing,
  size = 64,
}: {
  lit: number
  waxing: boolean
  size?: number
}) {
  const bulge = Math.abs(1 - 2 * lit) * 30
  const gibbous = lit > 0.5
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#1a2333" />
      <g transform={waxing ? undefined : 'rotate(180 32 32)'}>
        <path
          d={`M32 2a30 30 0 0 1 0 60a${bulge} 30 0 0 ${gibbous ? 1 : 0} 0-60Z`}
          fill="#f0ead8"
        />
      </g>
      <g fill="#000" fillOpacity=".1">
        <circle cx="38" cy="22" r="7" />
        <circle cx="26" cy="36" r="9" />
        <circle cx="42" cy="42" r="5" />
      </g>
    </svg>
  )
}

export interface Line {
  name: string
  colour: string
  values: readonly (number | null)[]
}

const nice = (span: number) => {
  const step = 10 ** Math.floor(Math.log10(span || 1))
  return [1, 2, 5, 10].map((k) => k * step).find((s) => span / s <= 4) ?? step
}

/**
 * 시간 그래프. 가리키거나 화살표 키로 옮기면 그 시각의 값을 읽음.
 * 막대(bars)는 아래쪽에 따로 그림
 */
export function TimeChart({
  times,
  lines,
  bars,
  height = 150,
  format,
  when,
  label,
  fill,
  day,
}: {
  times: readonly number[]
  lines: readonly Line[]
  bars?: readonly (number | null)[]
  height?: number
  format: (value: number) => string
  when: (time: number) => string
  label: string
  fill?: boolean
  day: (time: number) => string | undefined
}) {
  const [at, setAt] = useState<number>()
  const values = lines.flatMap((line) =>
    line.values.filter((v): v is number => v !== null && Number.isFinite(v)),
  )
  if (values.length < 2) return null
  const width = 366
  const left = 30
  const bottom = bars ? 40 : 20
  const low = Math.min(...values)
  const high = Math.max(...values)
  const step = nice(high - low || 1)
  const floor = Math.floor(low / step) * step
  const roof = Math.max(floor + step, Math.ceil(high / step) * step)
  // 뒤로 갈수록 시각 사이가 벌어지므로 차례가 아니라 시각으로 놓음
  const first = times[0]
  const span = times[times.length - 1] - first
  const x = (i: number) =>
    left + ((times[i] - first) / span) * (width - left - 4)
  const y = (value: number) =>
    14 + (1 - (value - floor) / (roof - floor)) * (height - bottom - 18)
  const path = (line: Line) => {
    let pen = false
    return line.values
      .map((value, i) => {
        if (value === null || !Number.isFinite(value)) {
          pen = false
          return ''
        }
        const command = pen ? 'L' : 'M'
        pen = true
        return `${command}${x(i).toFixed(1)} ${y(value).toFixed(1)}`
      })
      .join('')
  }
  const most = Math.max(1, ...(bars ?? []).map((value) => value ?? 0))
  const move = (clientX: number, box: DOMRect) => {
    const share = ((clientX - box.left) / box.width) * width
    const time = first + ((share - left) / (width - left - 4)) * span
    setAt(
      times.reduce(
        (best, one, i) =>
          Math.abs(one - time) < Math.abs(times[best] - time) ? i : best,
        0,
      ),
    )
  }
  const read =
    at === undefined
      ? undefined
      : `${when(times[at])} · ${lines
          .map((line) => {
            const value = line.values[at]
            const shown =
              value === null || !Number.isFinite(value) ? '–' : format(value)
            return lines.length > 1 ? `${line.name} ${shown}` : shown
          })
          .join(' · ')}`
  return (
    <div className={css.chart}>
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={times.length - 1}
        aria-valuenow={at ?? 0}
        aria-valuetext={read ?? when(times[0])}
        onPointerMove={(event) =>
          move(event.clientX, event.currentTarget.getBoundingClientRect())
        }
        onPointerDown={(event) =>
          move(event.clientX, event.currentTarget.getBoundingClientRect())
        }
        onPointerLeave={() => setAt(undefined)}
        onKeyDown={(event) => {
          const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
          if (!by) return
          event.preventDefault()
          setAt(Math.min(times.length - 1, Math.max(0, (at ?? 0) + by)))
        }}
      >
        <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {Array.from(
            { length: Math.round((roof - floor) / step) + 1 },
            (_, i) => floor + i * step,
          ).map((value) => (
            <g key={value}>
              <path
                d={`M${left} ${y(value)}H${width - 4}`}
                stroke="rgb(150 190 255 / 12%)"
              />
              <text x={left - 5} y={y(value) + 3} textAnchor="end">
                {format(value)}
              </text>
            </g>
          ))}
          {times.map((time, i) => {
            const name = day(time)
            return name ? (
              <g key={time}>
                <path
                  d={`M${x(i)} 12V${height - 14}`}
                  stroke="rgb(150 190 255 / 14%)"
                />
                <text x={x(i) + 3} y={height - 4}>
                  {name}
                </text>
              </g>
            ) : null
          })}
          {bars?.map((value, i) =>
            value ? (
              <rect
                key={times[i]}
                x={x(i) - 2.2}
                y={height - 17 - Math.max(1.5, (value / most) * 22)}
                width="4.4"
                height={Math.max(1.5, (value / most) * 22)}
                rx="1"
                fill="#4a9be8"
              />
            ) : null,
          )}
          {fill && lines.length === 1 && (
            <path
              d={`${path(lines[0])}L${x(times.length - 1)} ${y(floor)}L${x(0)} ${y(floor)}Z`}
              fill={lines[0].colour}
              fillOpacity=".16"
            />
          )}
          {lines.map((line) => (
            <path
              key={line.name}
              d={path(line)}
              fill="none"
              stroke={line.colour}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          ))}
          {at !== undefined && (
            <>
              <path
                d={`M${x(at)} 12V${height - 14}`}
                stroke="#fff"
                strokeOpacity=".7"
              />
              {lines.map((line) => {
                const value = line.values[at]
                return value === null || !Number.isFinite(value) ? null : (
                  <circle
                    key={line.name}
                    cx={x(at)}
                    cy={y(value)}
                    r="3"
                    fill={line.colour}
                    stroke="#0b1322"
                    strokeWidth="1.5"
                  />
                )
              })}
            </>
          )}
        </svg>
      </div>
      {read && <p className={css.read}>{read}</p>}
    </div>
  )
}
