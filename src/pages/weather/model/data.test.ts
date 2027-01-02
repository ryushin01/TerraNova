// 예보 모델 고르기와 지점 파일 읽기(0.25도와 0.5도가 섞인 파일)의 시험.

import { describe, expect, it } from 'vitest'
import { forecastCell, framesFor, parseModelFrames, readPoint } from './data'
import type { Meta, ModelFrames } from './data'

const frame = (...steps: number[]) => ({ low: 0, high: 1, curve: 1, steps })
const meta: Meta = {
  run: '2027-01-02T00:00:00.000Z',
  steps: [0, 3],
  layers: { temp: frame(0, 3, 240), fog: frame(0, 240) },
  points: [
    { names: [['temp', 10]], steps: [0, 3], side: 20 },
    { names: [['wave', 100]], steps: [0], side: 10 },
  ],
  credit: '',
}
const icon: ModelFrames = {
  id: 'icon',
  base: '/icon/',
  layers: { temp: frame(0, 180) },
}

describe('예보 모델 고르기', () => {
  it('고른 모델에 그 층과 시각이 있으면 그 그림을 쓴다', () => {
    expect(framesFor(meta, icon, 'temp', 100).model).toBe('icon')
    expect(framesFor(meta, undefined, 'temp', 100).model).toBe('ecmwf')
  })
  it('고른 모델이 계산하지 않는 층이거나 끝난 뒤면 ECMWF로 이어진다', () => {
    expect(framesFor(meta, icon, 'fog', 100).model).toBe('ecmwf')
    expect(framesFor(meta, icon, 'temp', 200)).toEqual({
      model: 'ecmwf',
      info: meta.layers.temp,
    })
    expect(framesFor(meta, icon, '없는 층', 0).info).toBeUndefined()
  })
  it('계산을 시작한 때가 다른 모델은 시각이 어긋나므로 쓰지 않는다', () => {
    const { layers } = icon
    const same = { run: '2027-01-02T00:00:00+00:00', layers }
    expect(parseModelFrames(same, meta.run)).toEqual(layers)
    expect(
      parseModelFrames({ ...same, run: '2027-01-01T12:00:00Z' }, meta.run),
    ).toBeNull()
    expect(parseModelFrames({ run: meta.run }, meta.run)).toBeNull()
  })
})

describe('지점 파일', () => {
  it('0.25도 자료가 있으면 그 간격으로 가장 가까운 점을 고른다', () => {
    const cell = forecastCell(meta, { lat: 37.57, lon: 126.98 })
    expect(cell).toMatchObject({ row: 10, column: 61, at: { lat: 37.5 } })
    expect(cell.at.lon).toBe(127)
    expect(cell.fine).toEqual({ y: 10, x: 8 })
    // 0.5도 자료만 든 옛 파일은 전과 같은 칸
    const old = { ...meta, points: [meta.points[1]] }
    expect(forecastCell(old, { lat: 37.57, lon: 126.98 })).toMatchObject({
      row: 10,
      column: 61,
      fine: { y: 5, x: 4 },
    })
  })
  it('날짜 변경선과 두 극에서도 파일 안의 자리를 벗어나지 않는다', () => {
    for (const lat of [90, 0, -90])
      for (const lon of [-180, 179.95, 180]) {
        const { row, column, y, x, fine } = forecastCell(meta, { lat, lon })
        expect([row, column].every((n) => n >= 0)).toBe(true)
        expect(row).toBeLessThan(36)
        expect(column).toBeLessThan(72)
        expect(Math.max(y, x)).toBeLessThan(10)
        expect(Math.max(fine.y, fine.x)).toBeLessThan(20)
      }
  })
  it('간격이 다른 두 묶음을 저마다의 자리에서 읽는다', () => {
    // 0.25도 묶음은 20×20점에 두 시각, 그 뒤로 0.5도 묶음 10×10점에 한 시각
    const data = new Int16Array(20 * 20 * 2 + 10 * 10).fill(-32768)
    const at = (10 * 20 + 8) * 2
    data[at] = 51
    data[at + 1] = -12
    data[20 * 20 * 2 + 5 * 10 + 4] = 130
    const { series } = readPoint(data.buffer, meta, { lat: 37.57, lon: 126.98 })
    expect(series.temp?.value).toEqual([5.1, 3.9])
    expect(series.wave?.value).toEqual([1.3])
  })
})
