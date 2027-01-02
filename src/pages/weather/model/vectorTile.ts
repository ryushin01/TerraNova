// OpenStreetMap 벡터 타일(MVT, 프로토콜 버퍼)에서 큰길과 철도의 선만 읽습니다. 쓰는 칸만 읽는 작은 해독기라 따로 받는 도구가 없습니다.

/** 길은 4, 철도는 5. 지구본의 선 종류(LINE_FRAGMENT)와 같음 */
export interface TileLine {
  kind: 4 | 5
  /** 타일 안의 자리. x·y가 번갈아 들고 0~1 */
  points: number[]
}

const ROADS = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary'])

/** 칸(번호와 값)을 차례로 읽음. 값은 정수이거나 바이트 묶음 */
function* fields(bytes: Uint8Array): Generator<[number, number | Uint8Array]> {
  let at = 0
  const varint = () => {
    let value = 0
    let scale = 1
    for (;;) {
      const byte = bytes[at++]
      value += (byte & 127) * scale
      if (byte < 128 || at >= bytes.length) return value
      scale *= 128
    }
  }
  while (at < bytes.length) {
    const head = varint()
    const wire = head & 7
    const field = Math.floor(head / 8)
    if (wire === 0) yield [field, varint()]
    else if (wire === 2) {
      const size = varint()
      yield [field, bytes.subarray(at, at + size)]
      at += size
    } else at += wire === 1 ? 8 : 4
  }
}
/** 길이를 앞에 둔 정수 묶음 */
function numbers(bytes: Uint8Array) {
  const list: number[] = []
  let value = 0
  let scale = 1
  for (const byte of bytes) {
    value += (byte & 127) * scale
    if (byte < 128) {
      list.push(value)
      value = 0
      scale = 1
    } else scale *= 128
  }
  return list
}
const bytesOf = (value: number | Uint8Array) =>
  typeof value === 'number' ? new Uint8Array() : value

/** 그리기 명령(옮기기 1, 긋기 2)을 선으로 */
function lines(commands: readonly number[], extent: number): number[][] {
  const found: number[][] = []
  let x = 0
  let y = 0
  for (let i = 0; i < commands.length;) {
    const head = commands[i++]
    const command = head & 7
    if (command > 2) continue
    for (let n = head >> 3; n > 0 && i + 1 < commands.length; n--) {
      // 0, -1, 1, -2…를 0, 1, 2, 3…으로 적은 것을 되돌림
      x += (commands[i] >> 1) ^ -(commands[i] & 1)
      y += (commands[i + 1] >> 1) ^ -(commands[i + 1] & 1)
      i += 2
      if (command === 1) found.push([])
      found.at(-1)?.push(x / extent, y / extent)
    }
  }
  return found.filter((line) => line.length > 3)
}

export function readRoads(tile: ArrayBuffer): TileLine[] {
  const words = new TextDecoder()
  const found: TileLine[] = []
  for (const [field, value] of fields(new Uint8Array(tile))) {
    if (field !== 3) continue
    const layer = [...fields(bytesOf(value))]
    const name = layer.find(([number]) => number === 1)?.[1]
    if (!name || words.decode(bytesOf(name)) !== 'transportation') continue
    const keys = layer
      .filter(([number]) => number === 3)
      .map(([, key]) => words.decode(bytesOf(key)))
    const values = layer
      .filter(([number]) => number === 4)
      .map(([, one]) => {
        const [first] = fields(bytesOf(one))
        return first[0] === 1 ? words.decode(bytesOf(first[1])) : ''
      })
    const extent = Number(layer.find(([number]) => number === 5)?.[1] ?? 4096)
    const label = keys.indexOf('class')
    for (const [number, feature] of layer) {
      if (number !== 2) continue
      const parts = new Map(fields(bytesOf(feature)))
      const tags = numbers(bytesOf(parts.get(2) ?? 0))
      const spot = tags.findIndex((tag, i) => i % 2 === 0 && tag === label)
      const kind = spot < 0 ? '' : (values.at(tags[spot + 1]) ?? '')
      if (kind !== 'rail' && !ROADS.has(kind)) continue
      for (const points of lines(numbers(bytesOf(parts.get(4) ?? 0)), extent))
        found.push({ kind: kind === 'rail' ? 5 : 4, points })
    }
  }
  return found
}
