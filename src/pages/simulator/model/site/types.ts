// 지구 위 "지점"의 모양입니다. 지점은 도시·화산·해구·해협·빙하·지역·바다·단층 여덟 종류가 있고,
// 종류마다 가진 정보가 다릅니다(도시는 인구, 화산은 최대 폭발 지수 등).
// 모든 지점이 kind 필드를 가지므로, kind를 확인하면 타입스크립트가 그 종류의 필드를 알아냅니다(구별된 유니온).

import type { LatLon } from '@/shared/lib'

/** 쓰나미가 퍼지는 바다 구역. 같은 구역에 접한 도시에만 쓰나미가 닿습니다 */
export type Basin =
  | 'pacific'
  | 'east-asian-seas'
  | 'south-china-sea'
  | 'indian'
  | 'atlantic'
  | 'mediterranean'

/** 지점의 종류 */
export type SiteKind =
  | 'city'
  | 'volcano'
  | 'trench'
  | 'strait'
  | 'glacier'
  | 'region'
  | 'ocean'
  | 'fault'

/** 모든 지점이 함께 가지는 정보. extends LatLon으로 위도·경도(lat, lon)를 물려받습니다 */
interface SiteBase extends LatLon {
  id: string
  name: string
  region: string
}

/** 도시 */
export interface City extends SiteBase {
  kind: 'city'
  /** 저지대 대표 고도 (m, 대략값) */
  elevation: number
  /** 도시권 인구 (백만 명, 대략값) */
  population: number
  coastal: boolean
  /** 이미 있는 제방·방조제가 막는 높이 (m) */
  defense: number
  /** 접한 바다 (내륙 도시는 빈 배열) */
  basins: Basin[]
}

/** 화산 */
export interface Volcano extends SiteBase {
  kind: 'volcano'
  /** 기록상 최대 화산폭발지수 */
  historicVei: number
  note: string
}

/** 해구(바다 밑의 깊은 골. 큰 지진과 쓰나미가 시작되는 곳) */
export interface Trench extends SiteBase {
  kind: 'trench'
  /** 기록상 최대 지진 규모 */
  historicMagnitude: number
  basin: Basin
  note: string
}

/** 해협(댐으로 막을 수 있는 좁은 바닷길) */
export interface Strait extends SiteBase {
  kind: 'strait'
  /** 댐으로 막으면 보호되는 도시 */
  protects: string[]
  note: string
}

/** 빙하·빙상 */
export interface Glacier extends SiteBase {
  kind: 'glacier'
  /** 전부 녹을 때 해수면 상승 잠재량 (m) */
  potentialRise: number
  note: string
}

/** 산불·가뭄이 일어나는 넓은 지역 */
export interface Region extends SiteBase {
  kind: 'region'
  /** 지역 반경 (km) */
  radiusKm: number
  /** 지역 인구 (백만 명, 대략값) */
  population: number
  /** 산불이 잘 나는 정도 0~1 */
  fireProne: number
  /** 가뭄이 잘 드는 정도 0~1 */
  droughtProne: number
  note: string
}

/** 소행성이 떨어질 수 있는 바다 지점 */
export interface Ocean extends SiteBase {
  kind: 'ocean'
  basin: Basin
  note: string
}

/** 내륙·연안의 활성 단층 */
export interface Fault extends SiteBase {
  kind: 'fault'
  /** 기록상(또는 추정) 최대 규모 */
  historicMagnitude: number
  note: string
}

/** 지점 = 여덟 종류 가운데 하나 */
export type Site =
  City | Volcano | Trench | Strait | Glacier | Region | Ocean | Fault
