// glTF 모형 바꿔 끼우기: 파일 찾기, 크기·가운데 맞춤, 색 옮기기, 없거나 망가지면 기본 모형 유지를 검사합니다.
// jsdom의 ArrayBuffer는 fetch가 돌려주는 것과 실행 영역이 달라 GLTFLoader가 받은 자료를 glTF로 알아보지 못하므로, 테스트 동안 fetch 쪽 것으로 맞춥니다(브라우저에서는 문제없음)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
} from 'three'
import {
  findModelUrl,
  loadCustomModel,
  swapCustomModels,
  toModelGeometry,
} from './customModels'

/** 삼각형의 위치 자료(base64). 길이 4, 앞쪽 +Z */
const TRIANGLE = new Uint8Array(
  new Float32Array([0, 0, -2, 1, 0, 2, -1, 0, 2]).buffer,
)
const TRIANGLE_BIN = `data:application/octet-stream;base64,${btoa(String.fromCharCode(...TRIANGLE))}`

/** 삼각형 하나짜리 glTF. 버퍼 주소를 주면(예: 따로 둔 .bin 이름) 그 주소를, 없으면 data URI로 품음 */
function triangleGltf(bufferUri = TRIANGLE_BIN): string {
  const bytes = TRIANGLE
  const gltf = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1] } }],
    buffers: [
      {
        byteLength: bytes.length,
        uri: bufferUri,
      },
    ],
    bufferViews: [{ buffer: 0, byteLength: bytes.length }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [-1, 0, -2],
        max: [1, 0, 2],
      },
    ],
  }
  return `data:model/gltf+json;base64,${btoa(JSON.stringify(gltf))}`
}

beforeEach(async () => {
  const response = await fetch('data:application/octet-stream,x')
  vi.stubGlobal('ArrayBuffer', (await response.arrayBuffer()).constructor)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('findModelUrl', () => {
  const files = {
    '/models/airliner.gltf': '/assets/airliner-1.gltf',
    '/models/airliner.glb': '/assets/airliner-2.glb',
    '/models/gen5.gltf': '/assets/gen5.gltf',
    '/models/gen5.bin': '/assets/gen5.bin',
  }

  it('종류 이름과 같은 파일을 찾고, .glb와 .gltf가 함께 있으면 .glb를 씁니다', () => {
    expect(findModelUrl(files, 'airliner')).toBe('/assets/airliner-2.glb')
    expect(findModelUrl(files, 'gen5')).toBe('/assets/gen5.gltf')
  })

  it('파일이 없으면 undefined', () => {
    expect(findModelUrl(files, 'carrier')).toBeUndefined()
  })
})

describe('toModelGeometry', () => {
  it('가장 긴 변을 1로 줄이고 가운데를 원점에 맞추며, 재질 색을 정점 색으로 옮깁니다', () => {
    const root = new Group()
    const mesh = new Mesh(
      new BoxGeometry(2, 1, 4),
      new MeshStandardMaterial({ color: '#ff0000' }),
    )
    mesh.position.set(10, 5, 3)
    root.add(mesh)
    const geometry = toModelGeometry(root, 'center')
    if (!geometry) throw new Error('모형이 만들어져야 합니다')
    geometry.computeBoundingBox()
    const box = geometry.boundingBox
    if (!box) throw new Error('경계 상자가 있어야 합니다')
    expect(box.max.z - box.min.z).toBeCloseTo(1)
    expect(box.max.x - box.min.x).toBeCloseTo(0.5)
    expect(box.min.z + box.max.z).toBeCloseTo(0)
    expect(box.min.y + box.max.y).toBeCloseTo(0)
    const color = geometry.getAttribute('color')
    expect([color.getX(0), color.getY(0), color.getZ(0)]).toEqual([1, 0, 0])
    expect(geometry.getAttribute('uv')).toBeUndefined()
  })

  it('base 기준이면 맨 아래(-Z 끝)가 원점에 옵니다(발사 모습처럼 서 있는 모형)', () => {
    const root = new Mesh(new BoxGeometry(1, 1, 2), new MeshStandardMaterial())
    const geometry = toModelGeometry(root, 'base')
    geometry?.computeBoundingBox()
    expect(geometry?.boundingBox?.min.z).toBeCloseTo(0)
    expect(geometry?.boundingBox?.max.z).toBeCloseTo(1)
  })

  it('메시가 없으면 null', () => {
    expect(toModelGeometry(new Group(), 'center')).toBeNull()
  })
})

describe('loadCustomModel', () => {
  it('폴더의 glTF를 읽어 모형 도형으로 돌려줍니다', async () => {
    const geometry = await loadCustomModel('fighter', {
      '/models/fighter.gltf': triangleGltf(),
    })
    expect(geometry?.getAttribute('position').count).toBe(3)
    geometry?.computeBoundingBox()
    expect(geometry?.boundingBox?.max.z).toBeCloseTo(0.5)
    const color = geometry?.getAttribute('color')
    expect(color?.getX(0)).toBeCloseTo(1)
  })

  it('.gltf가 따로 둔 .bin을 파일 이름으로 찾습니다(작은 파일은 빌드가 data URI로 넣어도)', async () => {
    const geometry = await loadCustomModel('aew', {
      '/models/aew.gltf': triangleGltf('aew.bin'),
      '/models/aew.bin': TRIANGLE_BIN,
    })
    expect(geometry?.getAttribute('position').count).toBe(3)
  })

  it('파일이 없으면 null(기본 모형 유지)', async () => {
    await expect(loadCustomModel('cruise', {})).resolves.toBeNull()
  })

  it('망가진 파일이면 경고만 남기고 null', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(
      loadCustomModel('tanker', {
        '/models/tanker.glb': 'data:model/gltf-binary;base64,bm90LWdsdGY=',
      }),
    ).resolves.toBeNull()
    expect(warn).toHaveBeenCalled()
  })
})

describe('swapCustomModels', () => {
  const files = { '/models/frigate.gltf': triangleGltf() }

  it('모형 파일이 있는 메시만 도형을 바꾸고 옛 도형을 해제합니다', async () => {
    const material = new MeshStandardMaterial()
    const replaced = new InstancedMesh(new BoxGeometry(), material, 2)
    replaced.userData.modelKey = 'frigate'
    const kept = new InstancedMesh(new BoxGeometry(), material, 2)
    kept.userData.modelKey = 'destroyer'
    const oldGeometry = replaced.geometry
    const dispose = vi.spyOn(oldGeometry, 'dispose')
    const keptGeometry = kept.geometry
    swapCustomModels([replaced, kept], files)
    await vi.waitFor(() => expect(replaced.geometry).not.toBe(oldGeometry))
    expect(replaced.geometry.getAttribute('position').count).toBe(3)
    expect(dispose).toHaveBeenCalled()
    expect(kept.geometry).toBe(keptGeometry)
  })

  it('읽기가 끝나기 전에 취소하면 바꾸지 않습니다(층이 사라진 뒤)', async () => {
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    mesh.userData.modelKey = 'frigate'
    const before = mesh.geometry
    const cancel = swapCustomModels([mesh], files)
    cancel()
    await loadCustomModel('frigate', files)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(mesh.geometry).toBe(before)
  })
})
