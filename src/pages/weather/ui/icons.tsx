// 선으로 그린 아이콘. 모두 24칸 그림판, 굵기 1.7로 맞춥니다.

const PATHS = {
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm4.8-1.7L20 20',
  locate:
    'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9ZM12 2.5v3m0 13v3M2.5 12h3m13 0h3',
  camera:
    'M4 8.5h3.2l1.5-2.5h6.6l1.5 2.5H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1Zm8 8.2a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8Z',
  share: 'M12 3.5v11M8 7l4-3.8L16 7M5.5 12v7.5h13V12',
  compass:
    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm3.6-12.6-2.2 5-5 2.2 2.2-5 5-2.2Z',
  sliders:
    'M3.5 7h9m4 0h4M12.5 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0ZM3.5 12h3m4 0h10m-14 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0Zm-3 5h8m4 0h5m-9 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z',
  layers:
    'm12 3.5 9 4.8-9 4.8-9-4.8 9-4.8ZM3.5 12.2 12 16.7l8.5-4.5M3.5 16l8.5 4.5L20.5 16',
  grid: 'M4 4h16v16H4V4Zm5.3 0v16m5.4-16v16M4 9.3h16M4 14.7h16',
  globe:
    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-9-9h18M12 3c3 2.6 4 5.6 4 9s-1 6.4-4 9c-3-2.6-4-5.6-4-9s1-6.4 4-9Z',
  play: 'M8 5.5v13l10.5-6.5L8 5.5Z',
  pause: 'M8.5 5.5v13m7-13v13',
  close: 'm6.5 6.5 11 11m0-11-11 11',
  star: 'm12 3.8 2.5 5.3 5.8.7-4.3 4 1.1 5.7-5.1-2.8-5.1 2.8 1.1-5.7-4.3-4 5.8-.7L12 3.8Z',
  volume:
    'M4 9.5v5h3.5l4.5 4v-13l-4.5 4H4Zm11.5-.8a5 5 0 0 1 0 6.6m2.6-9.2a8.6 8.6 0 0 1 0 11.8',
} as const
export type IconName = keyof typeof PATHS

export function Icon({
  name,
  size = 20,
  fill = false,
}: {
  name: IconName
  size?: number
  fill?: boolean
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={fill ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
