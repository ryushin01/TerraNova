// 군용기·군함·인공위성의 3D 모형을 코드로 만드는 파일입니다. 만드는 법은 운항 모형(trafficModels.ts)과 같고, 그쪽의 조각 도우미(box, tube, cone, wings, merge, paint)를 함께 씁니다.
//
// 규칙(AGENTS.md): 모형은 코드로 만든 저폴리만 쓰고, 상표·도장·로고를 넣지 않습니다. 실제 기종을 그대로 본뜨는 것이 아니라
// "실루엣 계열"의 특징(꼬리날개의 수와 기울기, 앞날개, 포탑, 비행갑판 등)만 살려 종류를 구별할 수 있게 했습니다.
// 재질은 운항 모형과 같은 것을 써서 셰이더를 새로 컴파일하지 않습니다.
// 아래 함수마다 달린 한 줄 설명은 "어떤 계열의 실루엣을 어떤 특징으로 나타냈는지"입니다.

import { BoxGeometry, CylinderGeometry } from 'three'
import type { BufferGeometry } from 'three'
import type { SatelliteModel } from '../../model/military/satellites'
import type { AircraftType, ShipClass } from '../../model/military/units'
import {
  box,
  buildModel,
  cone,
  merge,
  paint,
  tube,
  wings,
} from './trafficModels'

/** 조각을 놓을 자리 [x, y, z] */
type At = [number, number, number]

/**
 * 기울인 상자 조각(날개, 꼬리날개). roll은 앞쪽 축(Z)을 기준으로, pitch는 오른쪽 축(X)을 기준으로, yaw는 위쪽 축(Y)을 기준으로 돌린 각입니다.
 * 마지막 인자 `{ roll = 0, pitch = 0, yaw = 0 } = {}`는 "이름 붙은 선택 인자"를 받는 흔한 방법: 객체를 구조 분해하며 기본값을 줍니다
 */
function slab(
  w: number,
  h: number,
  l: number,
  hex: string,
  at: At,
  { roll = 0, pitch = 0, yaw = 0 } = {},
) {
  const g = new BoxGeometry(w, h, l)
  if (pitch) g.rotateX(pitch)
  if (roll) g.rotateZ(roll)
  if (yaw) g.rotateY(yaw)
  g.translate(...at)
  return paint(g, hex)
}

/** 각진 동체 조각: sides각 기둥을 Z축으로 눕히고 위아래로 납작하게 누릅니다(sides가 4면 마름모 단면) */
function prism(
  front: number,
  back: number,
  l: number,
  sides: number,
  hex: string,
  at: At,
  flatten = 0.6,
) {
  const g = new CylinderGeometry(front, back, l, sides)
  g.rotateX(Math.PI / 2)
  g.scale(1, flatten, 1)
  g.translate(...at)
  return paint(g, hex)
}

// ── 전투기 ──

const CANOPY = '#3b5f7a'
const GOLD_CANOPY = '#9c8445'

/** F-15·Su-27 계열: 쌍발, 똑바로 선 수직 꼬리날개 둘, 큰 후퇴익, 날개 밑 연료·무장 */
function gen4Heavy() {
  const body = '#8f9ba6'
  const dark = '#6d7984'
  return [
    tube(0.05, 0.06, 0.62, body, [0, 0, 0.05]),
    cone(0.05, 0.22, body, [0, 0, 0.47]),
    tube(0.045, 0.045, 0.34, dark, [0.05, -0.01, -0.36]),
    tube(0.045, 0.045, 0.34, dark, [-0.05, -0.01, -0.36]),
    slab(0.07, 0.06, 0.22, dark, [0.09, -0.02, 0.1]),
    slab(0.07, 0.06, 0.22, dark, [-0.09, -0.02, 0.1]),
    wings(
      [
        [0.08, 0.12],
        [0.45, -0.2],
        [0.45, -0.28],
        [0.08, -0.3],
      ],
      0,
      '#7d8994',
    ),
    wings(
      [
        [0.08, -0.36],
        [0.24, -0.46],
        [0.24, -0.52],
        [0.08, -0.5],
      ],
      0,
      '#7d8994',
    ),
    slab(0.012, 0.16, 0.16, dark, [0.09, 0.09, -0.4]),
    slab(0.012, 0.16, 0.16, dark, [-0.09, 0.09, -0.4]),
    // 날개 밑 외부 무장·연료
    tube(0.018, 0.018, 0.2, '#c9d1d8', [0.25, -0.04, -0.06]),
    tube(0.018, 0.018, 0.2, '#c9d1d8', [-0.25, -0.04, -0.06]),
    slab(0.05, 0.04, 0.16, CANOPY, [0, 0.055, 0.28]),
  ]
}

/** F-16 계열: 단발, 수직 꼬리날개 하나, 동체 아래 흡입구, 크롭드 델타 */
function gen4Light() {
  const body = '#a3adb7'
  return [
    tube(0.045, 0.045, 0.7, body, [0, 0, -0.02]),
    cone(0.045, 0.22, body, [0, 0, 0.44]),
    slab(0.07, 0.05, 0.22, '#6f7b86', [0, -0.06, 0.12]),
    wings(
      [
        [0.04, 0.32],
        [0.08, 0.05],
        [0.4, -0.18],
        [0.4, -0.24],
        [0.05, -0.24],
      ],
      0,
      '#8995a0',
    ),
    wings(
      [
        [0.04, -0.33],
        [0.2, -0.43],
        [0.2, -0.48],
        [0.04, -0.46],
      ],
      0,
      '#8995a0',
    ),
    slab(0.012, 0.2, 0.18, '#7c8893', [0, 0.11, -0.36], { pitch: -0.2 }),
    tube(0.016, 0.016, 0.16, '#d0d7de', [0.41, 0, -0.18]),
    tube(0.016, 0.016, 0.16, '#d0d7de', [-0.41, 0, -0.18]),
    slab(0.045, 0.045, 0.18, CANOPY, [0, 0.045, 0.24]),
  ]
}

/** 라팔·타이푼·그리펜 계열: 앞날개(카나드)와 큰 삼각 날개, 꼬리날개 하나 (수평 꼬리날개 없음) */
function gen45() {
  const body = '#99a4ae'
  return [
    tube(0.045, 0.05, 0.72, body, [0, 0, -0.02]),
    cone(0.045, 0.24, body, [0, 0, 0.46]),
    slab(0.12, 0.05, 0.2, '#727e89', [0, -0.05, 0.05]),
    wings(
      [
        [0.05, 0.05],
        [0.42, -0.33],
        [0.42, -0.38],
        [0.05, -0.38],
      ],
      -0.01,
      '#86929d',
    ),
    wings(
      [
        [0.04, 0.3],
        [0.17, 0.2],
        [0.17, 0.16],
        [0.04, 0.2],
      ],
      0.02,
      '#86929d',
    ),
    slab(0.012, 0.19, 0.2, '#76828d', [0, 0.1, -0.3], { pitch: -0.3 }),
    slab(0.045, 0.045, 0.18, CANOPY, [0, 0.05, 0.27]),
  ]
}

/** F-22·F-35·J-20·Su-57 계열: 마름모 단면 동체, 바깥으로 기운 꼬리날개 둘, 평행한 날개 모서리, 외부 무장 없음 */
function gen5() {
  const body = '#5f6872'
  const edge = '#4c545d'
  return [
    prism(0.06, 0.09, 0.66, 4, body, [0, 0, 0], 0.45),
    prism(0.001, 0.06, 0.3, 4, body, [0, 0, 0.48], 0.45),
    // 동체와 이어지는 넓은 몸통(차인)
    wings(
      [
        [0.02, 0.4],
        [0.13, 0.12],
        [0.13, -0.32],
        [0.02, -0.4],
      ],
      0.005,
      edge,
    ),
    // 앞전 후퇴 42°, 뒷전은 앞쪽으로 꺾인 다이아몬드 날개 (앞뒤 모서리가 평행)
    wings(
      [
        [0.1, 0.1],
        [0.43, -0.2],
        [0.43, -0.25],
        [0.1, -0.16],
      ],
      0,
      body,
    ),
    wings(
      [
        [0.09, -0.3],
        [0.25, -0.44],
        [0.25, -0.48],
        [0.09, -0.44],
      ],
      0,
      body,
    ),
    slab(0.012, 0.17, 0.18, edge, [0.12, 0.08, -0.34], { roll: -0.45 }),
    slab(0.012, 0.17, 0.18, edge, [-0.12, 0.08, -0.34], { roll: 0.45 }),
    slab(0.04, 0.04, 0.2, GOLD_CANOPY, [0, 0.04, 0.25]),
  ]
}

/** T-50 계열 고등 훈련기(곡예 비행): 단발, 앞뒤 두 좌석, 날개 앞 연장부, 날개 끝 레일, 꼬리 연막 노즐 */
function trainer() {
  const body = '#e4e9ee'
  const trim = '#2f5f8f'
  return [
    tube(0.045, 0.042, 0.68, body, [0, 0, -0.02]),
    cone(0.045, 0.24, body, [0, 0, 0.44]),
    // 날개 앞 연장부(LERX)와 사다리꼴 날개
    wings(
      [
        [0.04, 0.3],
        [0.09, 0.06],
        [0.38, -0.12],
        [0.38, -0.2],
        [0.05, -0.22],
      ],
      0,
      '#cdd5dd',
    ),
    wings(
      [
        [0.04, -0.3],
        [0.19, -0.4],
        [0.19, -0.45],
        [0.04, -0.44],
      ],
      0,
      '#cdd5dd',
    ),
    slab(0.012, 0.19, 0.17, trim, [0, 0.1, -0.35], { pitch: -0.25 }),
    // 앞뒤 두 좌석 조종석 (길게)
    slab(0.045, 0.045, 0.26, CANOPY, [0, 0.045, 0.22]),
    tube(0.014, 0.014, 0.14, trim, [0.39, 0, -0.14]),
    tube(0.014, 0.014, 0.14, trim, [-0.39, 0, -0.14]),
    // 몸통 옆 띠 (도장 대신 단색 띠)
    slab(0.093, 0.012, 0.5, trim, [0, -0.012, 0.02]),
  ]
}

function rotodome() {
  const g = new CylinderGeometry(0.1, 0.1, 0.022, 16)
  g.translate(0, 0.13, -0.16)
  return paint(g, '#3b4651')
}

/** E-3·E-7 계열 조기경보기: 여객기형 동체 위 기둥에 얹은 둥근 레이더 돔, 엔진 4개 */
function aew() {
  const body = '#c9d0d7'
  const wing = '#b3bcc5'
  const parts = [
    tube(0.05, 0.05, 0.84, body, [0, 0, -0.02]),
    cone(0.05, 0.12, body, [0, 0, 0.46]),
    cone(0.05, 0.14, body, [0, 0, -0.51], false),
    wings(
      [
        [0.04, 0.12],
        [0.48, -0.16],
        [0.48, -0.22],
        [0.04, -0.08],
      ],
      -0.01,
      wing,
    ),
    wings(
      [
        [0.03, -0.38],
        [0.18, -0.47],
        [0.18, -0.51],
        [0.03, -0.48],
      ],
      0,
      wing,
    ),
    slab(0.012, 0.15, 0.13, wing, [0, 0.09, -0.43]),
    // 레이더 돔(로토돔, 수평 원반)과 받침 기둥 둘
    rotodome(),
    slab(0.012, 0.09, 0.03, wing, [0, 0.075, -0.1]),
    slab(0.012, 0.09, 0.03, wing, [0, 0.075, -0.22]),
  ]
  for (const x of [0.17, 0.3, -0.17, -0.3])
    parts.push(
      tube(0.022, 0.022, 0.1, '#7f8b97', [x, -0.04, 0.02 - Math.abs(x) * 0.3]),
    )
  return parts
}

/** KC-46·KC-330 계열 공중급유기: 쌍발 여객기형 동체, 꼬리 아래 급유 붐, 날개 밑 급유 포드 */
function tanker() {
  const body = '#b9c2cb'
  const wing = '#a4aeb8'
  return [
    tube(0.055, 0.055, 0.82, body, [0, 0, -0.02]),
    cone(0.055, 0.13, body, [0, 0, 0.455]),
    cone(0.055, 0.15, body, [0, 0, -0.505], false),
    wings(
      [
        [0.04, 0.13],
        [0.5, -0.14],
        [0.5, -0.21],
        [0.04, -0.07],
      ],
      -0.012,
      wing,
    ),
    wings(
      [
        [0.03, -0.37],
        [0.19, -0.46],
        [0.19, -0.5],
        [0.03, -0.47],
      ],
      0,
      wing,
    ),
    slab(0.013, 0.17, 0.14, wing, [0, 0.1, -0.43]),
    tube(0.032, 0.032, 0.13, '#7f8b97', [0.21, -0.055, 0.03]),
    tube(0.032, 0.032, 0.13, '#7f8b97', [-0.21, -0.055, 0.03]),
    // 꼬리 아래로 비스듬히 내린 급유 붐과 날개 끝 쪽 급유 포드
    slab(0.016, 0.016, 0.26, '#5a6570', [0, -0.08, -0.6], { pitch: 0.45 }),
    tube(0.018, 0.018, 0.08, '#d2b35a', [0.4, -0.03, -0.12]),
    tube(0.018, 0.018, 0.08, '#d2b35a', [-0.4, -0.03, -0.12]),
  ]
}

/** B-2·B-21 계열 스텔스 폭격기: 꼬리날개 없는 전익, 톱니 모양 뒷전, 날개 위에 묻힌 흡입구 (길이 1 = 날개폭) */
function stealthBomber() {
  const skin = '#4a525b'
  const dark = '#383f47'
  return [
    // 앞전은 33° 후퇴한 한 직선, 뒷전은 W자 톱니
    wings(
      [
        [0, 0.24],
        [0.5, -0.08],
        [0.47, -0.12],
        [0.33, -0.04],
        [0.2, -0.14],
        [0.1, -0.06],
        [0, -0.14],
      ],
      0,
      skin,
    ),
    wings(
      [
        [0, 0.2],
        [0.12, 0.08],
        [0.1, -0.06],
        [0, -0.1],
      ],
      0.035,
      dark,
    ),
    prism(0.001, 0.07, 0.26, 4, skin, [0, 0.012, 0.11], 0.35),
    slab(0.05, 0.022, 0.1, dark, [0.09, 0.03, 0.02]),
    slab(0.05, 0.022, 0.1, dark, [-0.09, 0.03, 0.02]),
    slab(0.04, 0.02, 0.06, GOLD_CANOPY, [0, 0.04, 0.17]),
  ]
}

/** MH-60 계열 해상 작전 헬기 동체 (주 회전날개는 따로 돌림): 동체, 꼬리 붐, 꼬리 회전날개, 바퀴 */
function helicopter() {
  const body = '#7d8a96'
  const dark = '#59646e'
  return [
    tube(0.075, 0.06, 0.34, body, [0, 0, 0.12]),
    cone(0.075, 0.12, body, [0, -0.005, 0.35]),
    slab(0.11, 0.06, 0.18, dark, [0, 0.07, 0.08]),
    tube(0.028, 0.016, 0.42, body, [0, 0.03, -0.24]),
    slab(0.012, 0.14, 0.08, dark, [0, 0.09, -0.45], { pitch: -0.3 }),
    slab(0.004, 0.16, 0.02, '#c3cad1', [0.03, 0.1, -0.46]),
    wings(
      [
        [0.01, -0.36],
        [0.1, -0.4],
        [0.1, -0.43],
        [0.01, -0.42],
      ],
      0.02,
      dark,
    ),
    slab(0.045, 0.05, 0.14, CANOPY, [0, 0.03, 0.26]),
    slab(0.18, 0.012, 0.012, dark, [0, -0.08, 0.14]),
    slab(0.012, 0.012, 0.012, dark, [0, -0.08, -0.12]),
  ]
}

/** 헬기 주 회전날개 4장 (지름 약 0.83, 동체 위 원점 기준) */
export function buildRotor(): BufferGeometry {
  return merge([
    box(0.83, 0.006, 0.04, '#2c3238', [0, 0.115, 0.08]),
    box(0.04, 0.006, 0.83, '#2c3238', [0, 0.115, 0.08]),
    tube(0.02, 0.02, 0.04, '#2c3238', [0, 0.105, 0.08]),
  ])
}

// ── 함선 ──

const HULL = '#6b7682'
const DECK = '#4b545e'
const SUPER = '#8d98a3'
const VLS = '#2f363d'

/** 선체: 상자와 뾰족한 뱃머리 (beam: 길이 대비 폭) */
function hull(beam: number, height: number, hex = HULL) {
  const bow = new CylinderGeometry(0.001, beam / 2, 0.16, 4)
  bow.rotateX(Math.PI / 2)
  bow.rotateZ(Math.PI / 4)
  bow.scale(1, height / beam, 1)
  bow.translate(0, -height / 2, 0.42)
  return [
    box(beam, height, 0.84, hex, [0, -height / 2, -0.08]),
    paint(bow, hex),
  ]
}

/** 포탑: 포신 barrels개 */
function turret(at: At, size: number, barrels: number, facing = 1) {
  const parts = [box(size, size * 0.45, size * 1.1, '#7a858f', at)]
  for (let k = 0; k < barrels; k++) {
    const x = at[0] + (k - (barrels - 1) / 2) * size * 0.28
    parts.push(
      tube(size * 0.06, size * 0.07, size * 1.6, '#55606a', [
        x,
        at[1] + size * 0.05,
        at[2] + facing * size * 1.2,
      ]),
    )
  }
  return parts
}

function battleship() {
  return [
    ...hull(0.12, 0.05),
    box(0.11, 0.004, 0.8, DECK, [0, 0.001, -0.06]),
    ...turret([0, 0.025, 0.28], 0.07, 3),
    ...turret([0, 0.045, 0.17], 0.07, 3),
    ...turret([0, 0.025, -0.34], 0.07, 3, -1),
    // 탑형 함교와 굴뚝 둘
    box(0.07, 0.06, 0.16, SUPER, [0, 0.03, 0.02]),
    box(0.045, 0.1, 0.06, SUPER, [0, 0.1, 0.06]),
    box(0.03, 0.08, 0.035, '#5c6670', [0, 0.08, -0.05]),
    box(0.03, 0.08, 0.035, '#5c6670', [0, 0.08, -0.12]),
    box(0.006, 0.12, 0.006, '#c4ccd3', [0, 0.18, 0.06]),
    box(0.06, 0.04, 0.12, SUPER, [0, 0.02, -0.2]),
  ]
}

function cruiser() {
  return [
    ...hull(0.1, 0.05),
    box(0.09, 0.004, 0.8, DECK, [0, 0.001, -0.06]),
    // 앞뒤 두 덩어리 상부 구조물 (위상배열 레이더 면)
    box(0.08, 0.09, 0.17, SUPER, [0, 0.045, 0.06]),
    box(0.07, 0.07, 0.13, SUPER, [0, 0.035, -0.17]),
    box(0.04, 0.004, 0.04, '#3f6f8f', [0.041, 0.06, 0.1]),
    box(0.04, 0.004, 0.04, '#3f6f8f', [-0.041, 0.06, 0.1]),
    // 격자 마스트 둘
    box(0.01, 0.11, 0.01, '#c4ccd3', [0, 0.14, 0.04]),
    box(0.01, 0.09, 0.01, '#c4ccd3', [0, 0.11, -0.16]),
    // VLS와 함포
    box(0.06, 0.006, 0.09, VLS, [0, 0.003, 0.23]),
    box(0.06, 0.006, 0.09, VLS, [0, 0.003, -0.32]),
    ...turret([0, 0.012, 0.33], 0.035, 1),
    ...turret([0, 0.012, -0.41], 0.035, 1, -1),
  ]
}

function destroyer() {
  return [
    ...hull(0.12, 0.05),
    box(0.11, 0.004, 0.8, DECK, [0, 0.001, -0.06]),
    // 앞쪽 하나로 된 상부 구조물 (앞면이 기운 모양)
    slab(0.1, 0.09, 0.2, SUPER, [0, 0.045, 0.05], { pitch: 0.12 }),
    box(0.07, 0.05, 0.12, SUPER, [0, 0.025, -0.12]),
    box(0.03, 0.05, 0.04, '#5c6670', [0, 0.07, -0.07]),
    box(0.03, 0.05, 0.04, '#5c6670', [0, 0.06, -0.14]),
    slab(0.012, 0.14, 0.012, '#c4ccd3', [0, 0.15, 0.02], { pitch: -0.25 }),
    box(0.07, 0.006, 0.08, VLS, [0, 0.003, 0.24]),
    box(0.07, 0.006, 0.08, VLS, [0, 0.003, -0.28]),
    ...turret([0, 0.012, 0.34], 0.035, 1),
  ]
}

function frigate() {
  return [
    ...hull(0.13, 0.05),
    box(0.12, 0.004, 0.8, DECK, [0, 0.001, -0.06]),
    box(0.1, 0.08, 0.3, SUPER, [0, 0.04, 0]),
    box(0.012, 0.12, 0.012, '#c4ccd3', [0, 0.14, 0.05]),
    // 헬리콥터 갑판
    box(0.12, 0.006, 0.2, '#a9b3bc', [0, 0.003, -0.34]),
    box(0.06, 0.006, 0.06, VLS, [0, 0.003, 0.22]),
    ...turret([0, 0.012, 0.32], 0.035, 1),
  ]
}

function submarine() {
  const black = '#262b31'
  return [
    tube(0.06, 0.06, 0.8, black, [0, -0.01, -0.02]),
    cone(0.06, 0.14, black, [0, -0.01, 0.45]),
    cone(0.06, 0.16, black, [0, -0.01, -0.5], false),
    box(0.03, 0.08, 0.12, black, [0, 0.07, 0.18]),
    box(0.12, 0.006, 0.03, black, [0, 0.07, 0.2]),
    box(0.006, 0.1, 0.05, black, [0, -0.01, -0.52]),
    box(0.1, 0.006, 0.05, black, [0, -0.01, -0.52]),
  ]
}

// ── 인공위성 ──

const PANEL = '#4f7fc4'
const FOIL = '#c9a24a'
const SILVER = '#c3cad1'

/** 몸체 + 좌우 태양전지판 */
function satBus(bus = FOIL, span = 0.9) {
  return [
    box(0.22, 0.22, 0.26, bus, [0, 0, 0]),
    box(span / 2, 0.01, 0.2, PANEL, [span / 4 + 0.12, 0, 0]),
    box(span / 2, 0.01, 0.2, PANEL, [-span / 4 - 0.12, 0, 0]),
  ]
}

function station() {
  const parts = [
    box(1, 0.04, 0.04, SILVER, [0, 0, 0]),
    tube(0.06, 0.06, 0.5, '#e2e6ea', [0, 0, 0]),
    tube(0.05, 0.05, 0.18, '#e2e6ea', [0.12, 0, 0.12]),
  ]
  for (const x of [-0.45, -0.3, 0.3, 0.45])
    parts.push(box(0.1, 0.01, 0.5, PANEL, [x, 0, 0]))
  return parts
}

function telescope() {
  return [
    tube(0.13, 0.13, 0.62, SILVER, [0, 0, 0]),
    tube(0.13, 0.13, 0.02, '#1a1d21', [0, 0, 0.32]),
    box(0.06, 0.01, 0.5, PANEL, [0.2, 0, -0.05]),
    box(0.06, 0.01, 0.5, PANEL, [-0.2, 0, -0.05]),
  ]
}

function geoSat() {
  return [
    ...satBus(FOIL, 1.1),
    cone(0.12, 0.05, '#e8ecef', [0, -0.14, 0.05], false),
    cone(0.09, 0.04, '#e8ecef', [0.08, 0.13, 0.05]),
  ]
}

function recon() {
  return [
    tube(0.1, 0.1, 0.55, '#9aa4ad', [0, 0, 0]),
    tube(0.07, 0.07, 0.02, '#0d0f12', [0, -0.05, 0.28]),
    box(0.5, 0.01, 0.18, PANEL, [0.35, 0.05, -0.12]),
    box(0.5, 0.01, 0.18, PANEL, [-0.35, 0.05, -0.12]),
  ]
}

function nav() {
  return [
    ...satBus('#d7dde2', 0.8),
    box(0.16, 0.04, 0.16, '#8c96a0', [0, -0.13, 0]),
  ]
}

/** 항공기 유형 → 조각을 만드는 함수 */
const AIR_BUILDERS: Record<AircraftType, () => BufferGeometry[]> = {
  'gen4-heavy': gen4Heavy,
  'gen4-light': gen4Light,
  gen45,
  gen5,
  trainer,
  aew,
  tanker,
  'stealth-bomber': stealthBomber,
  helicopter,
}

/** 함선 유형 → 조각을 만드는 함수. Exclude<ShipClass, 'carrier'>는 ShipClass에서 'carrier'를 뺀 타입입니다(항공모함은 운항 모형을 같이 씀) */
const SHIP_BUILDERS: Record<
  Exclude<ShipClass, 'carrier'>,
  () => BufferGeometry[]
> = {
  battleship,
  cruiser,
  destroyer,
  frigate,
  submarine,
}

/** 위성 모형 → 조각을 만드는 함수 */
const SAT_BUILDERS: Record<SatelliteModel, () => BufferGeometry[]> = {
  station,
  telescope,
  bus: () => satBus(),
  geo: geoSat,
  recon,
  nav,
}

/** 항공기 모형을 만듭니다 */
export function buildAircraft(type: AircraftType): BufferGeometry {
  return merge(AIR_BUILDERS[type]())
}

/** 함선 모형을 만듭니다. 항공모함은 기존 운항 모형을 같이 씁니다 */
export function buildShip(kind: ShipClass): BufferGeometry {
  return kind === 'carrier'
    ? buildModel('carrier')
    : merge(SHIP_BUILDERS[kind]())
}

/** 위성 모형을 만듭니다 */
export function buildSatellite(model: SatelliteModel): BufferGeometry {
  return merge(SAT_BUILDERS[model]())
}

// ── 멀리서 보는 단순 모형(LOD) ──
// LOD(Level of Detail): 멀리 있어 작게 보일 때는 정점이 적은 단순한 모형으로 바꿔 그려 GPU 일을 줄이는 기법입니다
/** 기종별 단순 모형의 색과 날개폭 (길이 1 기준) */
const FAR_AIR: Record<AircraftType, { hex: string; span: number }> = {
  'gen4-heavy': { hex: '#8f9ba6', span: 0.9 },
  'gen4-light': { hex: '#a3adb7', span: 0.82 },
  gen45: { hex: '#99a4ae', span: 0.84 },
  gen5: { hex: '#5f6872', span: 0.86 },
  trainer: { hex: '#e4e9ee', span: 0.78 },
  aew: { hex: '#c9d0d7', span: 0.96 },
  tanker: { hex: '#b9c2cb', span: 1 },
  'stealth-bomber': { hex: '#4a525b', span: 1 },
  helicopter: { hex: '#7d8a96', span: 0.3 },
}

/**
 * 멀리서 볼 때 쓰는 단순 모형: 몸통 상자, 삼각 날개, 꼬리날개 (자세한 모형의 약 1/10 정점).
 * 같은 재질이라 셰이더를 새로 만들지 않음
 */
export function buildFarAircraft(type: AircraftType): BufferGeometry {
  const { hex, span } = FAR_AIR[type]
  const half = span / 2
  if (type === 'stealth-bomber')
    return merge([
      wings(
        [
          [0, 0.2],
          [half, -0.1],
          [0, -0.12],
        ],
        0,
        hex,
      ),
    ])
  return merge([
    box(0.08, 0.07, 0.9, hex, [0, 0, 0]),
    wings(
      [
        [0.03, 0.12],
        [half, -0.16],
        [0.03, -0.2],
      ],
      0,
      hex,
    ),
    box(0.012, 0.12, 0.12, hex, [0, 0.08, -0.38]),
  ])
}

const FAR_SHIP: Record<ShipClass, { hex: string; beam: number; top: number }> =
  {
    carrier: { hex: '#5f6b77', beam: 0.22, top: 0.03 },
    battleship: { hex: HULL, beam: 0.16, top: 0.1 },
    cruiser: { hex: HULL, beam: 0.13, top: 0.1 },
    destroyer: { hex: HULL, beam: 0.13, top: 0.09 },
    frigate: { hex: HULL, beam: 0.13, top: 0.08 },
    submarine: { hex: '#262b31', beam: 0.1, top: 0.05 },
  }

/** 멀리서 볼 때 쓰는 단순 함선: 선체 상자와 상부 구조물 상자 */
export function buildFarShip(kind: ShipClass): BufferGeometry {
  const { hex, beam, top } = FAR_SHIP[kind]
  return merge([
    box(beam, 0.05, 1, hex, [0, -0.01, 0]),
    box(beam * 0.5, top, 0.25, SUPER, [
      kind === 'carrier' ? -0.07 : 0,
      0.03,
      0,
    ]),
  ])
}
