// 날씨 그림: 해·달·구름·비·눈. 선 대신 면으로 칠해 작은 크기에서도 읽힙니다.

import type { Sign } from '../../model/forecast'

const CLOUD =
  'M7.2 18.5a4.2 4.2 0 0 1-.5-8.37 5.6 5.6 0 0 1 10.75-.72A4.6 4.6 0 0 1 17 18.5H7.2Z'
const SMALL =
  'M9.2 19.5a3.6 3.6 0 0 1-.35-7.18 4.8 4.8 0 0 1 9.2-.62A3.95 3.95 0 0 1 17.7 19.5H9.2Z'
const HIGH =
  'M7.2 14.5a4.2 4.2 0 0 1-.5-8.37 5.6 5.6 0 0 1 10.75-.72A4.6 4.6 0 0 1 17 14.5H7.2Z'
const MOON =
  'M15.8 14.9A7 7 0 0 1 9.2 5.1a7.3 7.3 0 1 0 9.7 8.9 7 7 0 0 1-3.1.9Z'

const rays = Array.from({ length: 8 }, (_, i) => i * 45)
const Sun = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g fill="#ffcf5c" stroke="#ffcf5c" strokeWidth="1.7" strokeLinecap="round">
    <circle cx={x} cy={y} r={r} stroke="none" />
    {rays.map((angle) => (
      <path
        key={angle}
        d={`M${x} ${y - r - 2.1}v-1.5`}
        transform={`rotate(${angle} ${x} ${y})`}
      />
    ))}
  </g>
)

export function WeatherIcon({
  sign,
  size = 22,
}: {
  sign: Sign
  size?: number
}) {
  const falling = ['rain', 'sleet', 'snow', 'storm'].includes(sign)
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      {sign === 'sun' && <Sun x={12} y={12} r={4.3} />}
      {sign === 'moon' && <path d={MOON} fill="#dfe9fb" />}
      {sign === 'sun-cloud' && (
        <>
          <Sun x={8.4} y={8} r={3.1} />
          <path d={SMALL} fill="#dfe8f7" />
        </>
      )}
      {sign === 'moon-cloud' && (
        <>
          <path
            d={MOON}
            fill="#dfe9fb"
            transform="translate(-1.5 -1.5) scale(.72)"
          />
          <path d={SMALL} fill="#c3d0e6" />
        </>
      )}
      {sign === 'cloud' && <path d={CLOUD} fill="#c9d5ea" />}
      {falling && <path d={HIGH} fill="#c9d5ea" />}
      {(sign === 'rain' || sign === 'sleet') && (
        <path
          d={
            sign === 'rain'
              ? 'M8.6 17.2l-1.1 3.4M12.4 17.2l-1.1 3.4M16.2 17.2l-1.1 3.4'
              : 'M8.6 17.2l-1.1 3.4M16.2 17.2l-1.1 3.4'
          }
          stroke="#6fb6ff"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      )}
      {(sign === 'snow' || sign === 'sleet') && (
        <g fill="#fff">
          {(sign === 'snow' ? [8, 12, 16] : [12]).map((x, i) => (
            <circle key={x} cx={x} cy={i % 2 ? 20.6 : 18.4} r="1.25" />
          ))}
        </g>
      )}
      {sign === 'storm' && (
        <path
          d="M13 15.2l-3.4 4.2h2.5L11 23l3.9-4.6h-2.6l1.7-3.2Z"
          fill="#ffcf5c"
        />
      )}
    </svg>
  )
}
