import {
  GRID_HEIGHT,
  GRID_WIDTH,
  average,
  gather,
  strength,
  toLat,
  toY,
} from './grid'

const frame = (value: number, hours: number) => ({
  values: new Float32Array(GRID_WIDTH * GRID_HEIGHT).fill(value),
  hours,
})

describe('격자 지도', () => {
  it('비의 세기는 약속한 문턱을 지킨다: 5mm는 3, 15mm는 5, 30mm는 7', () => {
    expect(strength('rain', 0)).toBe(0)
    expect(strength('rain', 5)).toBe(3)
    expect(strength('rain', 15)).toBe(5)
    expect(strength('rain', 30)).toBe(7)
    expect(strength('rain', 999)).toBe(10)
  })

  it('비는 구간마다 더하고, 바람은 가장 센 값을, 기온은 끝과 처음의 차이를 쓴다', () => {
    // 시간당 1mm로 3시간, 시간당 2mm로 6시간 = 15mm
    expect(gather('rain', [frame(1, 3), frame(2, 6)])[0]).toBeCloseTo(5)
    expect(gather('wind', [frame(6, 3), frame(10, 3)])[9]).toBeCloseTo(3)
    expect(gather('change', [frame(4, 0), frame(1, 3), frame(-3, 3)])[5]).toBe(
      -7,
    )
  })

  it('여러 모델은 칸마다 평균을 낸다', () => {
    const grids = [3, 6, 0].map((value) => new Float32Array([value, value * 2]))
    expect([...average(grids)]).toEqual([3, 6])
    expect([...average(grids.slice(0, 1))]).toEqual([3, 6])
  })

  it('메르카토르로 갔다 오면 위도가 그대로다', () => {
    for (const lat of [-80, -33.9, 0, 37.5, 70])
      expect(toLat(toY(lat))).toBeCloseTo(lat)
  })
})
