// 다가갔을 때의 길과 철도: 보고 있는 곳의 OpenStreetMap 타일(OpenFreeMap)을 받아 선으로 그립니다.

import { BufferAttribute, BufferGeometry, Group, LineSegments } from 'three'
import type { ShaderMaterial } from 'three'
import { latLonToVector3 } from '@/shared/lib'
import { readRoads } from '../../model/vectorTile'

const SOURCE = 'https://tiles.openfreemap.org/planet'
const DEG = Math.PI / 180
/** 한꺼번에 들고 있는 타일 */
const MOST = 48

const mercator = (lat: number) =>
  0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * DEG) / 2)) / (2 * Math.PI)
const latOf = (y: number) =>
  (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / Math.PI) * 180

export class RoadTiles {
  readonly group = new Group()
  /** 지금 자리의 타일이 하나라도 그려졌는지. 그때는 거친 큰길을 감춤 */
  ready = false
  private readonly tiles = new Map<
    string,
    LineSegments<BufferGeometry, ShaderMaterial> | undefined
  >()
  private readonly material: ShaderMaterial
  private readonly stop = new AbortController()
  private root?: Promise<string>
  private checked = 0

  constructor(material: ShaderMaterial) {
    this.material = material
    this.group.visible = false
  }

  /** 지금 판의 타일 주소. 날마다 바뀌어 처음 한 번 물어봄 */
  private async template() {
    const answer: unknown = await (
      await fetch(SOURCE, { signal: this.stop.signal })
    ).json()
    const url: unknown =
      typeof answer === 'object' && answer !== null && 'tiles' in answer
        ? Array.isArray(answer.tiles) && answer.tiles[0]
        : undefined
    if (typeof url !== 'string' || !url.startsWith('https://'))
      throw new Error('길 타일 주소를 모름')
    return url
  }

  update(
    now: number,
    show: boolean,
    { lat, lon, reach }: { lat: number; lon: number; reach: number },
  ) {
    const wide = (reach / DEG) * 2
    const on = show && wide < 24
    this.group.visible = on
    if (!on) {
      this.ready = false
      return
    }
    if (now - this.checked < 500) return
    this.checked = now
    const z = Math.max(6, Math.min(10, Math.round(Math.log2((360 / wide) * 3))))
    const all = 2 ** z
    const x = Math.floor(((lon + 180) / 360) * all)
    const y = Math.floor(mercator(Math.max(-84, Math.min(84, lat))) * all)
    const side = Math.min(3, Math.ceil((wide / 360) * all * 0.5))
    const wanted = new Set<string>()
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -side; dx <= side; dx++)
        if (y + dy >= 0 && y + dy < all)
          wanted.add(`${z}/${(((x + dx) % all) + all) % all}/${y + dy}`)
    for (const key of wanted) if (!this.tiles.has(key)) this.load(key)
    let drawn = false
    for (const [key, tile] of this.tiles) {
      if (tile) {
        tile.visible = wanted.has(key)
        drawn ||= tile.visible
      }
      // 오래된 것부터 버림
      if (this.tiles.size > MOST && !wanted.has(key)) {
        this.tiles.delete(key)
        tile?.geometry.dispose()
        if (tile) this.group.remove(tile)
      }
    }
    this.ready = drawn
  }

  private load(key: string) {
    this.tiles.set(key, undefined)
    this.root ??= this.template()
    void this.root
      .then(async (root) => {
        const [z, x, y] = key.split('/').map(Number)
        const response = await fetch(
          root
            .replace('{z}', String(z))
            .replace('{x}', String(x))
            .replace('{y}', String(y)),
          { signal: this.stop.signal },
        )
        if (!response.ok) return
        const geometry = this.shape(await response.arrayBuffer(), z, x, y)
        if (!this.tiles.has(key)) return geometry.dispose()
        const tile = new LineSegments(geometry, this.material)
        tile.frustumCulled = false
        this.tiles.set(key, tile)
        this.group.add(tile)
      })
      // 받지 못하면 거친 큰길이 그대로 남음
      .catch(() => {})
  }

  private shape(body: ArrayBuffer, z: number, x: number, y: number) {
    const all = 2 ** z
    const position: number[] = []
    const kinds: number[] = []
    for (const { kind, points } of readRoads(body))
      for (let i = 0; i < points.length; i += 2) {
        const spot = latLonToVector3(
          {
            lon: ((x + points[i]) / all) * 360 - 180,
            lat: latOf((y + points[i + 1]) / all),
          },
          1.0016,
        )
        // 가운데 점은 앞 선분의 끝이자 다음 선분의 처음
        for (let k = 0; k < (i > 0 && i < points.length - 2 ? 2 : 1); k++) {
          position.push(...spot)
          kinds.push(kind)
        }
      }
    const geometry = new BufferGeometry()
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array(position), 3),
    )
    geometry.setAttribute(
      'aKind',
      new BufferAttribute(new Float32Array(kinds), 1),
    )
    return geometry
  }

  dispose() {
    this.stop.abort()
    for (const tile of this.tiles.values()) tile?.geometry.dispose()
    this.tiles.clear()
  }
}
