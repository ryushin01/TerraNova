// 비행기·배·우주왕복선의 3D 모형을 코드로 만드는 파일입니다(외부 3D 파일을 받지 않음).
//
// 만드는 법: 상자·원기둥·원뿔·평면 날개 같은 기본 도형을 조각으로 만들고, 조각마다 색을 "정점에" 칠한 뒤, 하나의 도형으로 합칩니다(merge).
// - 하나로 합치는 까닭: 조각마다 물체를 만들면 비행기 한 대가 그리기 명령 수십 번이 됩니다. 합치면 한 번입니다.
// - 색을 정점에 칠하는 까닭: 재질 하나로 여러 색을 낼 수 있어, 모든 모형이 재질(= 셰이더) 하나를 함께 씁니다.
//   새 재질을 만들면 그때마다 셰이더를 컴파일하느라 화면이 멈칫합니다.
// 같은 종류의 모형은 인스턴스 메시 하나로 여러 대를 그립니다(Traffic.tsx).
// 좌표 약속: 앞쪽이 +Z, 위쪽이 +Y, 길이는 약 1. 화면에 놓을 때 크기를 곱합니다.

import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** 모형의 종류: 여객기, 초대형 여객기, 화물기, 초대형 수송기, 전투기, 항공모함, 크루즈선, 컨테이너선, 궤도선(우주왕복선 본체), 발사 모습(탱크·부스터를 단 채 서 있는 모습. 맨 아래가 원점이고 +Z로 섬) */
export type ModelKind =
  | 'airliner'
  | 'superjumbo'
  | 'freighter'
  | 'heavylift'
  | 'fighter'
  | 'carrier'
  | 'cruise'
  | 'container'
  | 'orbiter'
  | 'stack'

/** 조각을 놓을 자리 [x, y, z] */
type At = [number, number, number]

// 색을 계산할 때 쓰는 임시 Color 객체(매번 새로 만들지 않음)
const tint = new Color()

/**
 * 조각에 색을 칠합니다(정점마다 같은 색).
 * 먼저 색인을 풀고(toNonIndexed) uv를 지웁니다: 합치려면 모든 조각의 속성 구성이 같아야 하는데, 직접 만든 날개에는 색인과 uv가 없기 때문입니다
 */
export function paint(geometry: BufferGeometry, hex: string): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry
  if (flat !== geometry) geometry.dispose()
  flat.deleteAttribute('uv')
  tint.set(hex)
  const count = flat.getAttribute('position').count
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    colors[i * 3] = tint.r
    colors[i * 3 + 1] = tint.g
    colors[i * 3 + 2] = tint.b
  }
  flat.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return flat
}

/** 상자 조각: 폭(w)·높이(h)·길이(l), 색, 자리, 옆으로 돌린 각(yaw) */
export function box(
  w: number,
  h: number,
  l: number,
  hex: string,
  at: At,
  yaw = 0,
) {
  const g = new BoxGeometry(w, h, l)
  if (yaw) g.rotateY(yaw)
  g.translate(...at)
  return paint(g, hex)
}

/** Z축으로 누운 원기둥 조각(동체, 엔진). 앞과 뒤의 반지름을 다르게 주면 점점 가늘어집니다 */
export function tube(
  front: number,
  back: number,
  l: number,
  hex: string,
  at: At,
) {
  const g = new CylinderGeometry(front, back, l, 10)
  g.rotateX(Math.PI / 2)
  g.translate(...at)
  return paint(g, hex)
}

/** 원뿔 조각(기수, 꼬리). forward면 뾰족한 끝이 +Z(앞), 아니면 −Z(뒤)를 향합니다 */
export function cone(
  r: number,
  l: number,
  hex: string,
  at: At,
  forward = true,
) {
  const g = new ConeGeometry(r, l, 10)
  g.rotateX(forward ? Math.PI / 2 : -Math.PI / 2)
  g.translate(...at)
  return paint(g, hex)
}

/**
 * 평면 날개 조각: 높이 y의 XZ 평면에 놓인 볼록 다각형. 오른쪽(x > 0) 꼭짓점만 주면 왼쪽을 거울처럼 만들어 좌우 대칭이 됩니다.
 * 다각형을 첫 꼭짓점에서 부채꼴로 삼각형들로 나눕니다(GPU는 삼각형만 그릴 수 있음)
 */
export function wings(points: [number, number][], y: number, hex: string) {
  const position: number[] = []
  for (const side of [1, -1])
    for (let i = 1; i < points.length - 1; i++)
      for (const [x, z] of [points[0], points[i], points[i + 1]])
        position.push(x * side, y, z)
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.computeVertexNormals()
  return paint(g, hex)
}

/** 조각들을 하나의 도형으로 합치고, 쓴 조각들은 해제합니다 */
export function merge(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  merged.computeBoundingSphere()
  return merged
}

/** 강조색(사이트의 포인트 색과 같은 하늘색) */
const ACCENT = '#00a1ff'

function airliner() {
  const body = '#e9f1f8'
  return [
    tube(0.055, 0.055, 0.82, body, [0, 0, -0.02]),
    cone(0.055, 0.14, body, [0, 0, 0.46]),
    cone(0.055, 0.16, body, [0, 0, -0.51], false),
    wings(
      [
        [0.04, 0.14],
        [0.52, -0.12],
        [0.52, -0.2],
        [0.04, -0.06],
      ],
      -0.012,
      '#c7d3df',
    ),
    wings(
      [
        [0.03, -0.37],
        [0.2, -0.47],
        [0.2, -0.51],
        [0.03, -0.47],
      ],
      0,
      '#c7d3df',
    ),
    box(0.014, 0.17, 0.14, ACCENT, [0, 0.1, -0.43]),
    tube(0.03, 0.03, 0.12, '#8a98a6', [0.21, -0.05, 0.03]),
    tube(0.03, 0.03, 0.12, '#8a98a6', [-0.21, -0.05, 0.03]),
  ]
}

/** 4발 엔진 (날개 밑 안쪽·바깥쪽) */
function fourEngines(inner: number, outer: number, y: number, z: number) {
  const parts: BufferGeometry[] = []
  for (const x of [inner, outer, -inner, -outer])
    parts.push(
      tube(0.028, 0.028, 0.11, '#8a98a6', [x, y, z - Math.abs(x) * 0.28]),
    )
  return parts
}

/** A380급 초대형 여객기: 2층 객실이라 키가 큰 동체, 엔진 4개, 큰 날개 */
function superjumbo() {
  const body = '#eef3f8'
  const wing = '#c7d3df'
  const deck = tube(0.06, 0.06, 0.8, body, [0, 0, -0.02])
  deck.scale(1, 1.35, 1)
  const nose = cone(0.06, 0.13, body, [0, 0, 0.445])
  nose.scale(1, 1.35, 1)
  const tail = cone(0.06, 0.16, body, [0, 0, -0.5], false)
  tail.scale(1, 1.35, 1)
  return [
    deck,
    nose,
    tail,
    // 2층 창 띠
    box(0.122, 0.006, 0.6, '#5d7690', [0, 0.04, 0.02]),
    wings(
      [
        [0.05, 0.16],
        [0.5, -0.14],
        [0.5, -0.21],
        [0.05, -0.08],
      ],
      -0.03,
      wing,
    ),
    wings(
      [
        [0.03, -0.36],
        [0.2, -0.46],
        [0.2, -0.5],
        [0.03, -0.47],
      ],
      0.01,
      wing,
    ),
    box(0.014, 0.2, 0.16, ACCENT, [0, 0.14, -0.42]),
    ...fourEngines(0.17, 0.31, -0.07, 0.06),
  ]
}

/** 747 화물기급: 앞쪽 위로 솟은 혹(조종실), 창 없는 동체, 엔진 4개 */
function freighter() {
  const body = '#dfe5ea'
  const wing = '#c0cad3'
  return [
    tube(0.055, 0.055, 0.82, body, [0, 0, -0.02]),
    cone(0.055, 0.13, body, [0, 0, 0.455]),
    cone(0.055, 0.15, body, [0, 0, -0.505], false),
    // 앞쪽 위 혹
    tube(0.035, 0.045, 0.26, body, [0, 0.05, 0.27]),
    cone(0.035, 0.08, body, [0, 0.05, 0.44]),
    wings(
      [
        [0.04, 0.14],
        [0.5, -0.15],
        [0.5, -0.22],
        [0.04, -0.07],
      ],
      -0.02,
      wing,
    ),
    wings(
      [
        [0.03, -0.37],
        [0.2, -0.47],
        [0.2, -0.51],
        [0.03, -0.48],
      ],
      0,
      wing,
    ),
    box(0.014, 0.18, 0.15, '#7f8c8d', [0, 0.11, -0.43]),
    ...fourEngines(0.16, 0.3, -0.06, 0.06),
  ]
}

/** An-225·An-124급 초대형 수송기: 동체 위에 붙은 높은 날개, 엔진 6개, H자 꼬리 */
function heavylift() {
  const body = '#d4dbe1'
  const wing = '#b8c2cb'
  const parts = [
    tube(0.065, 0.06, 0.82, body, [0, -0.01, -0.02]),
    cone(0.065, 0.12, body, [0, -0.01, 0.45]),
    cone(0.06, 0.16, body, [0, 0.01, -0.51], false),
    wings(
      [
        [0.04, 0.1],
        [0.5, -0.1],
        [0.5, -0.16],
        [0.04, -0.12],
      ],
      0.055,
      wing,
    ),
    wings(
      [
        [0.03, -0.4],
        [0.2, -0.46],
        [0.2, -0.5],
        [0.03, -0.49],
      ],
      0.06,
      wing,
    ),
    box(0.012, 0.13, 0.1, '#8a96a2', [0.2, 0.1, -0.47]),
    box(0.012, 0.13, 0.1, '#8a96a2', [-0.2, 0.1, -0.47]),
    // 바퀴 덮개(동체 아래 양옆)
    box(0.14, 0.03, 0.3, '#9aa6b1', [0, -0.065, 0.02]),
  ]
  for (const x of [0.14, 0.24, 0.34])
    for (const side of [1, -1])
      parts.push(
        tube(0.024, 0.024, 0.09, '#7f8b97', [side * x, 0.025, 0.07 - x * 0.2]),
      )
  return parts
}

function fighter() {
  const body = '#8d99a5'
  return [
    tube(0.045, 0.04, 0.8, body, [0, 0, -0.05]),
    cone(0.045, 0.25, body, [0, 0, 0.475]),
    wings(
      [
        [0.04, 0.22],
        [0.4, -0.28],
        [0.4, -0.34],
        [0.04, -0.34],
      ],
      0,
      '#76828e',
    ),
    box(0.012, 0.13, 0.12, '#6c7884', [0.07, 0.07, -0.36]),
    box(0.012, 0.13, 0.12, '#6c7884', [-0.07, 0.07, -0.36]),
    box(0.05, 0.035, 0.14, ACCENT, [0, 0.045, 0.22]),
  ]
}

function carrier() {
  return [
    box(0.17, 0.07, 0.95, '#5f6b77', [0, -0.03, 0]),
    box(0.24, 0.015, 1, '#39424b', [0.02, 0.012, 0]),
    box(0.1, 0.014, 0.4, '#39424b', [0.11, 0.012, -0.12], 0.16),
    box(0.045, 0.08, 0.14, '#8a96a2', [-0.09, 0.06, -0.05]),
    box(0.008, 0.002, 0.9, '#e8eef3', [0.02, 0.0205, 0]),
  ]
}

function cruise() {
  const white = '#f3f6f9'
  return [
    box(0.19, 0.07, 1, white, [0, -0.02, 0]),
    box(0.195, 0.022, 1.005, '#1f3c5a', [0, -0.045, 0]),
    box(0.17, 0.05, 0.78, white, [0, 0.04, -0.03]),
    box(0.15, 0.045, 0.6, '#dde5ec', [0, 0.085, -0.06]),
    box(0.11, 0.04, 0.36, white, [0, 0.125, -0.08]),
    box(0.05, 0.07, 0.09, ACCENT, [0, 0.175, -0.2]),
  ]
}

const CONTAINER_COLORS = [
  '#b5523b',
  '#2e7cb8',
  '#c9a227',
  '#3f8f5a',
  '#d07a2a',
  '#7f8c8d',
]

function container() {
  return [
    box(0.17, 0.07, 1, '#2c3e50', [0, -0.02, 0]),
    box(0.175, 0.02, 1.005, '#7a2e2a', [0, -0.05, 0]),
    ...CONTAINER_COLORS.map((hex, i) =>
      box(0.15, 0.05, 0.1, hex, [0, 0.04, 0.36 - i * 0.12]),
    ),
    box(0.15, 0.1, 0.07, '#e8edf2', [0, 0.065, -0.44]),
  ]
}

function orbiter() {
  const white = '#f4f6f8'
  const dark = '#23272d'
  const delta: [number, number][] = [
    [0.07, 0.15],
    [0.42, -0.3],
    [0.42, -0.38],
    [0.07, -0.38],
  ]
  return [
    box(0.16, 0.1, 0.78, white, [0, 0.01, -0.02]),
    box(0.16, 0.03, 0.78, dark, [0, -0.05, -0.02]),
    cone(0.08, 0.2, white, [0, 0, 0.47]),
    wings(delta, -0.03, white),
    wings(delta, -0.036, dark),
    box(0.014, 0.2, 0.16, white, [0, 0.14, -0.33]),
    tube(0.03, 0.035, 0.06, dark, [0, 0.03, -0.43]),
    tube(0.03, 0.035, 0.06, dark, [0.045, -0.01, -0.43]),
    tube(0.03, 0.035, 0.06, dark, [-0.045, -0.01, -0.43]),
  ]
}

function stack() {
  const tank = '#d9773a'
  const booster = '#eef2f5'
  const shuttle = orbiter().map((part) => {
    part.scale(0.62, 0.62, 0.62)
    part.translate(0, 0.17, 0.42)
    return part
  })
  return [
    tube(0.1, 0.1, 0.82, tank, [0, 0, 0.41]),
    cone(0.1, 0.16, tank, [0, 0, 0.9]),
    tube(0.045, 0.045, 0.78, booster, [0.15, 0, 0.39]),
    tube(0.045, 0.045, 0.78, booster, [-0.15, 0, 0.39]),
    cone(0.045, 0.08, booster, [0.15, 0, 0.82]),
    cone(0.045, 0.08, booster, [-0.15, 0, 0.82]),
    ...shuttle,
  ]
}

/** 종류 → 조각을 만드는 함수 */
const BUILDERS: Record<ModelKind, () => BufferGeometry[]> = {
  airliner,
  superjumbo,
  freighter,
  heavylift,
  fighter,
  carrier,
  cruise,
  container,
  orbiter,
  stack,
}

/** 종류의 모형을 만듭니다(조각을 만들어 합침) */
export function buildModel(kind: ModelKind): BufferGeometry {
  return merge(BUILDERS[kind]())
}

/** 발사 불꽃: 맨 아래(원점)에서 -Z로 뻗는 원뿔 */
export function buildFlame(): BufferGeometry {
  const g = new ConeGeometry(0.11, 0.34, 10)
  g.rotateX(-Math.PI / 2)
  g.translate(0, 0, -0.17)
  return g
}
