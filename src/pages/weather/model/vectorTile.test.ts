import { describe, expect, it } from 'vitest'
import { readRoads } from './vectorTile'

/** 시험용으로 타일을 지음: 칸 번호와 값(글·바이트·수)을 프로토콜 버퍼로 */
const varint = (value: number): number[] =>
  value < 128 ? [value] : [(value & 127) | 128, ...varint(value >> 7)]
const pack = (field: number, value: number | string | number[]): number[] => {
  if (typeof value === 'number') return [...varint(field * 8), ...varint(value)]
  const body =
    typeof value === 'string' ? [...new TextEncoder().encode(value)] : value
  return [...varint(field * 8 + 2), ...varint(body.length), ...body]
}
const zigzag = (n: number) => (n < 0 ? -n * 2 - 1 : n * 2)
const line = (tag: number) =>
  pack(2, [
    ...pack(2, [0, tag]),
    // (1024, 2048)로 옮겨 (2048, 2048)까지 긋기
    ...pack(4, [
      9,
      ...varint(zigzag(1024)),
      ...varint(zigzag(2048)),
      10,
      ...varint(zigzag(1024)),
      0,
    ]),
  ])
const layer = (name: string) =>
  pack(3, [
    ...pack(1, name),
    ...line(0),
    ...line(1),
    ...line(2),
    ...pack(3, 'class'),
    ...pack(4, pack(1, 'motorway')),
    ...pack(4, pack(1, 'rail')),
    ...pack(4, pack(1, 'path')),
    ...pack(5, 4096),
  ])
const tile = (...layers: number[][]) => new Uint8Array(layers.flat()).buffer

describe('readRoads', () => {
  it('길 층에서 큰길과 철도만, 타일 안의 비율로 읽는다', () => {
    expect(readRoads(tile(layer('water'), layer('transportation')))).toEqual([
      { kind: 4, points: [0.25, 0.5, 0.5, 0.5] },
      { kind: 5, points: [0.25, 0.5, 0.5, 0.5] },
    ])
  })
  it('길이 없는 타일이면 비어 있다', () => {
    expect(readRoads(tile(layer('water')))).toEqual([])
    expect(readRoads(new ArrayBuffer(0))).toEqual([])
  })
})
