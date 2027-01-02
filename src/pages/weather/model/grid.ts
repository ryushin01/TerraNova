// 평면 격자 지도의 값: 앞으로 24시간의 비·눈·바람과 기온 변화를 0.5도 칸마다 셉니다.

export type GridKind = 'rain' | 'snow' | 'wind' | 'change'
export const GRID_WIDTH = 720
export const GRID_HEIGHT = 360

/**
 * 비·눈·바람은 0~10의 세기로. 기준은 사람이 느끼는 문턱: 3은 비 오는 날, 5는 15mm, 7은 물이 넘치기 시작하는 30mm.
 * 사이는 곧은 선으로 이음
 */
const SCALES: Record<Exclude<GridKind, 'change'>, readonly number[]> = {
  // 세기 0, 1, 2, … 10에 해당하는 값
  rain: [0, 0.5, 2, 5, 10, 15, 22, 30, 50, 80, 120],
  snow: [0, 0.3, 1, 2, 4, 7, 11, 16, 24, 35, 50],
  wind: [3, 6, 8, 10, 12.5, 15, 17.5, 20.5, 24, 28.5, 33],
}

export function strength(kind: keyof typeof SCALES, value: number): number {
  const scale = SCALES[kind]
  if (!(value > scale[0])) return 0
  const next = scale.findIndex((mark) => mark >= value)
  if (next < 0) return 10
  return next - 1 + (value - scale[next - 1]) / (scale[next] - scale[next - 1])
}

/** 여러 장을 칸마다 모음: 비·눈은 (시간당 양 × 구간 길이)의 합, 바람은 가장 센 값 */
export function gather(
  kind: GridKind,
  frames: readonly { values: Float32Array; hours: number }[],
): Float32Array {
  const grid = new Float32Array(GRID_WIDTH * GRID_HEIGHT)
  if (kind === 'change') {
    const first = frames[0].values
    const last = frames[frames.length - 1].values
    return grid.map((_, i) => last[i] - first[i])
  }
  for (const { values, hours } of frames)
    for (let i = 0; i < grid.length; i++)
      grid[i] =
        kind === 'wind'
          ? Math.max(grid[i], values[i])
          : grid[i] + values[i] * hours
  return grid.map((value) => strength(kind, value))
}

/** 여러 모델이 저마다 센 값의 평균. 어느 하나만 크게 본 칸은 옅어짐 */
export const average = (grids: readonly Float32Array[]): Float32Array =>
  grids[0].map(
    (_, i) => grids.reduce((sum, grid) => sum + grid[i], 0) / grids.length,
  )

/** 메르카토르: 위도(도) → 세로 자리(0 적도, ±1이 경도 180도와 같은 길이) */
export const toY = (lat: number) =>
  Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI
export const toLat = (y: number) =>
  (Math.atan(Math.exp(y * Math.PI)) * 360) / Math.PI - 90
