// 저장소 맨 위 models/ 폴더에 넣은 glTF(.glb·.gltf) 모형으로 코드로 만든 모형을 바꿔 끼우는 파일입니다.
//
// - 파일 이름이 모형 종류 이름입니다(예: models/airliner.glb). 목록에 따로 적지 않아도 빌드·개발 서버가 폴더를 읽어 찾습니다.
// - 읽은 모형은 코드 모형과 같은 약속(앞쪽 +Z, 위쪽 +Y, 가장 긴 변 1, 가운데가 원점)으로 맞추고,
//   재질 색을 정점 색으로 옮겨 하나의 도형으로 합칩니다. 그래서 모든 모형이 재질(셰이더) 하나를 계속 함께 쓰고 인스턴스로 그려집니다.
// - 파일이 없거나 읽지 못하면 아무것도 바꾸지 않습니다(코드 모형 그대로, 오프라인에서도 같음).
// 사용법: docs/DEVELOPMENT.md "3D 모형 바꾸기", models/README.md

import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  LoadingManager,
  Mesh,
  Vector3,
} from 'three'
import type { Material, Object3D } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** 폴더 안 파일 경로 → 브라우저가 받을 주소 */
export type ModelFiles = Record<string, string>

/** 모형을 놓는 기준점: center는 가운데, base는 맨 아래(-Z 끝, 발사 모습처럼 서 있는 모형) */
export type ModelAnchor = 'center' | 'base'

// 빌드가 models/ 폴더를 읽어 주소 목록을 만듭니다. .bin은 .gltf가 따로 둔 자료 파일이라 함께 넣습니다.
// eager: 목록(주소 문자열)만 미리 담고, 모형 자체는 쓸 때 받습니다. 폴더가 비면 빈 목록이라 첫 화면에 더해지는 것이 없습니다
const MODEL_FILES: ModelFiles = import.meta.glob('/models/*.{glb,gltf,bin}', {
  query: '?url',
  import: 'default',
  eager: true,
})

/** 코드 모형의 기준점이 맨 아래인 종류(발사 모습: 원점에서 +Z로 섬) */
const BASE_ANCHORED = new Set(['stack'])

/** 경로의 파일 이름(폴더·?뒤 제외) */
const fileName = (path: string) =>
  decodeURIComponent(path.split(/[?#]/)[0].split('/').pop() ?? '')

/** 종류 이름의 모형 주소. .glb와 .gltf가 함께 있으면 한 파일로 끝나는 .glb를 씁니다 */
export function findModelUrl(
  files: ModelFiles,
  key: string,
): string | undefined {
  const byName = new Map(
    Object.entries(files).map(([path, url]) => [fileName(path), url]),
  )
  return byName.get(`${key}.glb`) ?? byName.get(`${key}.gltf`)
}

/** 재질의 기본 색. 색이 없는 재질이면 흰색(정점 색만 씀) */
function materialColor(material: Material | undefined): Color {
  return material && 'color' in material && material.color instanceof Color
    ? material.color
    : new Color(1, 1, 1)
}

/**
 * 메시 하나를 "위치·법선·색"만 가진 색인 없는 도형으로 바꿉니다(장면 안 위치·회전·크기를 정점에 굽기).
 * 합치려면 모든 조각의 속성 구성이 같아야 해서 uv·접선 같은 나머지 속성은 지웁니다(텍스처는 쓰지 않음)
 */
function bakeMesh(mesh: Mesh): BufferGeometry {
  const source = mesh.geometry.clone()
  source.applyMatrix4(mesh.matrixWorld)
  const flat = source.index ? source.toNonIndexed() : source
  if (flat !== source) source.dispose()
  const position = flat.getAttribute('position')
  const vertexColor = flat.hasAttribute('color')
    ? flat.getAttribute('color')
    : null
  const materials = Array.isArray(mesh.material)
    ? mesh.material
    : [mesh.material]
  // 여러 재질을 쓰는 메시는 그룹(정점 범위)마다 재질이 다르므로 정점마다 자기 재질 색을 고릅니다
  const materialOf = new Array<Material | undefined>(position.count).fill(
    materials[0],
  )
  for (const group of flat.groups)
    for (let i = group.start; i < group.start + group.count; i++)
      materialOf[i] = materials[group.materialIndex ?? 0]
  const colors = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) {
    const tint = materialColor(materialOf[i])
    // 모형 파일에 정점 색(COLOR_0)이 있으면 재질 색과 곱합니다(glTF 규칙과 같음). getX는 정규화된 정수 색도 0~1로 풀어 줌
    const [r, g, b] = vertexColor
      ? [vertexColor.getX(i), vertexColor.getY(i), vertexColor.getZ(i)]
      : [1, 1, 1]
    colors[i * 3] = tint.r * r
    colors[i * 3 + 1] = tint.g * g
    colors[i * 3 + 2] = tint.b * b
  }
  const baked = new BufferGeometry()
  baked.setAttribute('position', position.clone())
  if (flat.hasAttribute('normal'))
    baked.setAttribute('normal', flat.getAttribute('normal').clone())
  else baked.computeVertexNormals()
  baked.setAttribute('color', new Float32BufferAttribute(colors, 3))
  flat.dispose()
  return baked
}

/**
 * 읽은 장면 → 코드 모형과 같은 약속의 도형 하나. 메시가 없거나 크기가 0이면 null.
 * glTF 규칙도 위쪽 +Y, 앞쪽 +Z라 방향은 돌리지 않고, 크기(가장 긴 변 1)와 자리(가운데 또는 맨 아래)만 맞춥니다
 */
export function toModelGeometry(
  root: Object3D,
  anchor: ModelAnchor,
): BufferGeometry | null {
  root.updateMatrixWorld(true)
  const parts: BufferGeometry[] = []
  root.traverse((object) => {
    // 점·선은 빼고 삼각형 메시만(스킨 메시는 기본 자세로)
    if (object instanceof Mesh && object.geometry.getAttribute('position'))
      parts.push(bakeMesh(object))
  })
  if (parts.length === 0) return null
  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts)
  // 조각마다 위치·법선·색만 가진 새 도형이라 속성 구성이 같아 늘 합쳐집니다
  if (merged !== parts[0]) for (const p of parts) p.dispose()
  merged.computeBoundingBox()
  const box = merged.boundingBox
  const size = box?.getSize(new Vector3())
  const longest = size ? Math.max(size.x, size.y, size.z) : 0
  if (!box || !(longest > 0)) {
    merged.dispose()
    return null
  }
  const center = box.getCenter(new Vector3())
  // base면 -Z 끝을 원점에 둡니다(발사 모습의 불꽃이 원점에서 뻗음)
  if (anchor === 'base') center.z = box.min.z
  merged.translate(-center.x, -center.y, -center.z)
  merged.scale(1 / longest, 1 / longest, 1 / longest)
  merged.computeBoundingBox()
  merged.computeBoundingSphere()
  return merged
}

// 종류마다 한 번만 읽습니다(운항·군사·훈련 층이 같은 종류를 함께 씀). 층마다 복사본을 가져가 각자 해제합니다
const cache = new Map<string, Promise<BufferGeometry | null>>()

/**
 * 종류 이름의 모형 파일을 읽어 도형으로 돌려줍니다. 파일이 없거나 읽지 못하면 null(기본 모형을 그대로 씀).
 * glTF 읽기 도구는 모형 파일이 있을 때만 따로 받습니다(첫 화면 묶음에 넣지 않음)
 */
export function loadCustomModel(
  key: string,
  files: ModelFiles = MODEL_FILES,
): Promise<BufferGeometry | null> {
  const url = findModelUrl(files, key)
  if (!url) return Promise.resolve(null)
  const cached = cache.get(url)
  if (cached) return cached
  const loading = (async () => {
    try {
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
        import('three/examples/jsm/loaders/GLTFLoader.js'),
        import('three/examples/jsm/libs/meshopt_decoder.module.js'),
      ])
      const byName = new Map(
        Object.entries(files).map(([path, href]) => [fileName(path), href]),
      )
      const manager = new LoadingManager()
      // .gltf가 가리키는 .bin은 빌드가 이름에 해시를 붙여 옮기므로, 파일 이름으로 실제 주소를 찾아 줍니다.
      // 작은 .gltf는 빌드가 data URI로 넣어 "data:model/x.bin"처럼 이어 붙은 주소가 오므로, 쉼표 있는 진짜 data URI만 그대로 둡니다
      manager.setURLModifier((requested) =>
        /^data:[^,]*,/.test(requested)
          ? requested
          : (byName.get(fileName(requested)) ?? requested),
      )
      const loader = new GLTFLoader(manager)
      // meshopt로 줄인 모형도 읽습니다(해독기가 코드 안에 있어 오프라인에서도 됨). Draco는 해독기 파일이 따로 필요해 쓰지 않음
      loader.setMeshoptDecoder(MeshoptDecoder)
      const gltf = await loader.loadAsync(url)
      const geometry = toModelGeometry(
        gltf.scene,
        BASE_ANCHORED.has(key) ? 'base' : 'center',
      )
      if (!geometry) throw new Error('그릴 메시가 없습니다')
      return geometry
    } catch (error) {
      console.warn(`[models] ${key} 모형을 읽지 못해 기본 모형을 씁니다`, error)
      return null
    }
  })()
  cache.set(url, loading)
  return loading
}

/**
 * 메시들 가운데 userData.modelKey의 모형 파일이 있는 것만 도형을 바꿔 끼우고 옛 도형을 해제합니다.
 * 돌려주는 함수로 취소합니다(층이 사라진 뒤에 읽기가 끝나면 바꾸지 않음)
 */
export function swapCustomModels(
  meshes: Mesh[],
  files: ModelFiles = MODEL_FILES,
): () => void {
  let cancelled = false
  for (const mesh of meshes) {
    const key: unknown = mesh.userData.modelKey
    if (typeof key !== 'string' || !findModelUrl(files, key)) continue
    void loadCustomModel(key, files).then((geometry) => {
      if (cancelled || !geometry) return
      const previous = mesh.geometry
      // 복사본을 끼웁니다: 층마다 자기 도형을 해제하므로 같은 도형을 함께 쓰면 안 됨
      mesh.geometry = geometry.clone()
      previous.dispose()
    })
  }
  return () => {
    cancelled = true
  }
}
