// 지구 셰이더(GPU에서 지구를 그리는 프로그램)에 넘기는 값들의 모양입니다.
// 모델(계산)과 셰이더(그림) 사이의 "계약서" 역할을 합니다: 모델은 이 모양으로 값을 만들고, 셰이더는 이 모양을 받아 그립니다.
// center는 모두 구 위의 3D 좌표이고, radius는 지구 중심에서 본 각(라디안)입니다.

import type { Vec3 } from '@/shared/lib'

/** 쓰나미 파면(퍼져 나가는 고리) 하나 */
export interface WaveInput {
  center: Vec3
  /** 파면의 중심각 (라디안) */
  radius: number
  strength: number
}

/** 화산재·충돌 잔해 구름 하나 */
export interface AshInput {
  center: Vec3
  radius: number
  amount: number
}

/** 열대 저기압의 소용돌이 구름 하나. hemisphere는 도는 방향을 정합니다(북반구 반시계, 남반구 시계) */
export interface StormInput {
  center: Vec3
  radius: number
  strength: number
  hemisphere: 1 | -1
}

/** 산불 하나: 범위 안에 불씨 무늬와 연기를 그립니다 */
export interface FireInput {
  center: Vec3
  radius: number
  /** 불이 타는 정도 0~1 (0이면 탄 자리만) */
  intensity: number
  /** 탄 자리 진하기 0~1 */
  scar: number
}

/** 가뭄 하나: 범위 안의 땅이 누렇게 마릅니다 */
export interface DroughtInput {
  center: Vec3
  radius: number
  amount: number
}

/**
 * 지구 위로 솟는 입체 효과 하나(화산 분출 기둥, 소행성 충돌 불덩이, 지진 충격파 고리).
 * 셰이더가 아니라 따로 만든 3D 도형으로 그립니다(Plumes.tsx)
 */
export interface PlumeInput {
  id: string
  /** 화산 분출 기둥 또는 소행성 충돌 불덩이 */
  kind: 'volcano' | 'impact' | 'quake'
  center: Vec3
  /** 분출 후 지난 시간 (초) */
  age: number
  size: number
}

/** 소행성 충돌 불덩이·버섯구름을 그리는 시간(화면 초) */
export const IMPACT_PLUME_SECONDS = 25

/** 태양 폭풍 오로라: 지자기 극을 둘러싼 빛의 띠 */
export interface AuroraInput {
  /** 밝기 0~1 (0이면 그리지 않음) */
  strength: number
  /** 띠가 내려오는 지자기 위도 (°) */
  lat: number
}

/** 한 프레임에 지구 셰이더로 넘기는 값 전체(태양 방향, 해수면, 얼음·눈·건조·구름, 그리고 재해 목록들) */
export interface PlanetFrame {
  sun: Vec3
  seaLevel: number
  seaIceLatN: number
  seaIceLatS: number
  snowLatN: number
  snowLatS: number
  snowAltitude: number
  aridity: number
  cloudCover: number
  /** 구름이 흘러간 정도 (텍스처 u 좌표) */
  cloudOffset: number
  waves: WaveInput[]
  ashes: AshInput[]
  storms: StormInput[]
  plumes: PlumeInput[]
  fires: FireInput[]
  droughts: DroughtInput[]
  aurora: AuroraInput
}

/**
 * 셰이더가 한 번에 받을 수 있는 재해 수의 한도.
 * GLSL(셰이더 언어)의 배열은 길이가 고정이라, 셰이더 코드와 여기 숫자가 반드시 같아야 합니다(lib/shaders.ts)
 */
export const MAX_WAVES = 4
export const MAX_ASHES = 6
export const MAX_STORMS = 8
export const MAX_FIRES = 6
export const MAX_DROUGHTS = 4
