// 해수면과 기온의 추이를 보여 주는 작은 선 그래프입니다. 차트 라이브러리 없이 SVG로 직접 그립니다(선 하나짜리 그래프에 라이브러리는 너무 무거움).
// 접근성: 그림은 보조 수단이고, 같은 값을 아래의 표로도 제공합니다(그래프를 볼 수 없는 사용자도 숫자를 읽을 수 있게).

import { useId, useState } from 'react'
import type { PointerEvent } from 'react'
import type { HistoryPoint } from '../../model/world/types'
import { decimalYearToDate, formatSigned } from '@/shared/lib'
import { useT } from '../i18n'

/** 그래프의 좌표 크기(SVG 안의 단위. 실제 화면 크기는 CSS가 늘리고 줄임)와 안쪽 여백 */
const W = 320
const H = 96
const PAD = { top: 10, right: 8, bottom: 18, left: 40 }

/** 그래프 하나가 받는 값. value는 점에서 그릴 값을 꺼내는 함수, format은 값을 글로 바꾸는 함수입니다 */
interface SeriesChartProps {
  title: string
  unit: string
  points: HistoryPoint[]
  value: (p: HistoryPoint) => number
  format: (v: number) => string
}

/** 가로축 눈금 글(연도)과 마우스를 올렸을 때의 글(연·월) */
const yearLabel = (y: number) => String(decimalYearToDate(y).getUTCFullYear())
const monthLabel = (y: number) => {
  const d = decimalYearToDate(y)
  return `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/** 한 계열짜리 작은 선 그래프(축 하나). 마우스를 올리면 세로선과 그 지점의 값을 보여 줍니다 */
function SeriesChart({ title, unit, points, value, format }: SeriesChartProps) {
  const titleId = useId()
  const [hover, setHover] = useState<number | null>(null)
  // 그릴 값들과 최솟값·최댓값. 값이 모두 같으면 세로 범위가 0이 되어 나눗셈이 깨지므로 위아래로 조금 벌립니다
  const values = points.map(value)
  let min = Math.min(...values)
  let max = Math.max(...values)
  if (max - min < 1e-6) {
    min -= 0.5
    max += 0.5
  }
  const x0 = points[0].year
  const x1 = points[points.length - 1].year
  // sx, sy: 자료의 값(연도, 수치)을 그래프 안의 좌표로 바꾸는 함수(스케일). sy는 화면 좌표가 아래로 갈수록 커지므로 뒤집습니다(1 − …)
  const sx = (y: number) =>
    PAD.left + ((y - x0) / Math.max(1e-9, x1 - x0)) * (W - PAD.left - PAD.right)
  const sy = (v: number) =>
    PAD.top + (1 - (v - min) / (max - min)) * (H - PAD.top - PAD.bottom)
  // 선의 경로 글자를 만듭니다. SVG의 path는 "M x,y"(그 점으로 이동) 뒤에 "L x,y"(그 점까지 선)를 이어 씁니다
  const path = points
    .map(
      (p, i) =>
        `${i ? 'L' : 'M'}${sx(p.year).toFixed(1)},${sy(values[i]).toFixed(1)}`,
    )
    .join('')

  // 마우스(포인터)가 움직일 때: 화면 좌표를 그래프 좌표로 바꿔 가장 가까운 점을 찾습니다
  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * W
    let best = 0
    for (let i = 1; i < points.length; i++) {
      if (
        Math.abs(sx(points[i].year) - x) < Math.abs(sx(points[best].year) - x)
      )
        best = i
    }
    setHover(best)
  }

  // 올려 둔 점과 값(없으면 null)
  const h = hover === null ? null : { p: points[hover], v: values[hover] }

  return (
    <figure className="grid gap-1">
      <figcaption id={titleId} className="flex items-baseline justify-between">
        <span className="label-caps">
          {title} ({unit})
        </span>
        <span className="display-num text-sm text-ice">
          {h
            ? `${yearLabel(h.p.year)} · ${format(h.v)}`
            : format(values[values.length - 1])}
        </span>
      </figcaption>
      {/* 그림은 보조 수단이고, 값은 아래 표로도 제공 */}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-none"
        aria-hidden="true"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {[min, max].map((v) => (
          <g key={v}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={sy(v)}
              y2={sy(v)}
              stroke="var(--color-line)"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 6}
              y={sy(v) + 3}
              textAnchor="end"
              fontSize={9}
              fill="var(--color-muted)"
            >
              {format(v)}
            </text>
          </g>
        ))}
        <text x={PAD.left} y={H - 4} fontSize={9} fill="var(--color-muted)">
          {yearLabel(x0)}
        </text>
        <text
          x={W - PAD.right}
          y={H - 4}
          fontSize={9}
          textAnchor="end"
          fill="var(--color-muted)"
        >
          {yearLabel(x1)}
        </text>
        <path
          d={path}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {h ? (
          <g>
            <line
              x1={sx(h.p.year)}
              x2={sx(h.p.year)}
              y1={PAD.top}
              y2={H - PAD.bottom}
              stroke="var(--color-line-strong)"
              strokeWidth={1}
            />
            <circle
              cx={sx(h.p.year)}
              cy={sy(h.v)}
              r={4}
              fill="var(--color-accent)"
              stroke="var(--color-panel-solid)"
              strokeWidth={2}
            />
          </g>
        ) : null}
        {/* 마우스를 잡기 쉬운 투명 영역 */}
        <rect
          x={PAD.left}
          y={0}
          width={W - PAD.left - PAD.right}
          height={H}
          fill="transparent"
        />
      </svg>
    </figure>
  )
}

/** 해수면·기온 추이: 작은 그래프 둘과 표 */
export function HistoryChart({ points }: { points: HistoryPoint[] }) {
  const { t } = useT()
  // 점이 둘은 있어야 선을 그릴 수 있음(그 전에는 안내 글)
  if (points.length < 2) {
    return (
      <section aria-labelledby="history-title" className="grid gap-2">
        <h3 id="history-title" className="label-caps">
          {t('history.title')}
        </h3>
        <p className="text-sm text-muted">{t('history.empty')}</p>
      </section>
    )
  }
  // 표에는 12줄 안팎만 보이게 점을 솎습니다(마지막 점은 꼭 넣음)
  const step = Math.max(1, Math.ceil(points.length / 12))
  const rows = points.filter(
    (_, i) => i % step === 0 || i === points.length - 1,
  )
  return (
    <section aria-labelledby="history-title" className="grid gap-3">
      <h3 id="history-title" className="label-caps">
        {t('history.title')}
      </h3>
      <SeriesChart
        title={t('hud.sea')}
        unit="m"
        points={points}
        value={(p) => p.seaLevel}
        format={(v) => `${formatSigned(v, 2)}`}
      />
      <SeriesChart
        title={t('hud.temp')}
        unit="°C"
        points={points}
        value={(p) => p.warming}
        format={(v) => `${formatSigned(v, 2)}`}
      />
      <details className="text-sm">
        <summary className="label-caps min-h-11 cursor-pointer content-center">
          {t('history.table')}
        </summary>
        <div
          className="max-h-48 overflow-y-auto"
          tabIndex={0}
          role="region"
          aria-label={t('history.tableRegion')}
        >
          <table className="w-full text-left">
            <caption className="sr-only">{t('history.caption')}</caption>
            <thead className="label-caps">
              <tr>
                <th scope="col" className="py-1 font-semibold">
                  {t('history.year')}
                </th>
                <th scope="col" className="py-1 font-semibold">
                  {t('hud.sea')}
                </th>
                <th scope="col" className="py-1 font-semibold">
                  {t('history.temp')}
                </th>
                <th scope="col" className="py-1 font-semibold">
                  {t('hud.flooded')}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.year} className="border-t border-line">
                  <th scope="row" className="py-1 font-normal">
                    {monthLabel(p.year)}
                  </th>
                  <td className="display-num">
                    {formatSigned(p.seaLevel, 2)}m
                  </td>
                  <td className="display-num">
                    {formatSigned(p.warming, 2)}°C
                  </td>
                  <td className="display-num">
                    {t('hud.count', { n: p.floodedCities })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  )
}
