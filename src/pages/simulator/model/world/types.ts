// 시뮬레이터가 다루는 "세계"의 모든 자료 모양(타입)을 모아 둔 파일입니다.
// 실행되는 코드는 없고 약속만 있습니다. 타입을 먼저 읽으면 상태 저장소(store.ts)와 계산(engine.ts)이 무엇을 주고받는지 한눈에 보입니다.
// pages/simulator/model은 화면(ui)과 무관한 계산·상태를 두는 곳입니다(FSD의 세그먼트).

import type { BuiltStructure } from '../structure/types'
import type { ScenarioId } from './scenario'
import type { SpeedId } from './time'
import type { MissionState } from './missions'
import type { Text } from '../text'

/** 사건의 분위기. 사건 기록에서 색과 글머리("주의", "위험")를 정합니다 */
export type EventTone = 'info' | 'good' | 'warn' | 'danger'

/** 사건 기록 한 줄(예: "2031년 부산에 방조제 완공"). text는 한국어·영어를 함께 담습니다(model/text.ts) */
export interface WorldEvent {
  id: number
  year: number
  tone: EventTone
  text: Text
  /** 미션이 정해 둔 사건의 안내 (같은 순간의 재해 기록보다 먼저 쌓임) */
  mission?: boolean
}

/** 화산 분화 한 번의 기록 */
export interface Eruption {
  id: string
  volcanoId: string
  // requestedVei는 사용자가 고른 세기, vei는 그 화산이 실제로 낼 수 있는 한도 안에서 정해진 세기(화산 폭발 지수, 0~8)
  requestedVei: number
  vei: number
  year: number
  // 애니메이션의 기준 시각. performance.now()가 주는 "페이지를 연 뒤 흐른 밀리초"입니다.
  // 시뮬레이션 연도(year)와 따로 두는 까닭: 재해의 화면 효과(퍼지는 구름 등)는 재생을 멈춰도 실제 시간으로 흘러야 하기 때문입니다
  startedAt: number
  ashRadiusKm: number
  affectedCityIds: string[]
}

/** 쓰나미가 도시에 닿은 결과: 큰 피해 · 작은 피해 · 방파제가 막음 */
export type TsunamiOutcome = 'hit' | 'minor' | 'blocked'

/** 쓰나미가 한 도시에 미친 영향(도달 표의 한 줄) */
export interface TsunamiImpact {
  cityId: string
  distanceKm: number
  waveHeight: number
  arrivalHours: number
  outcome: TsunamiOutcome
}

/** 쓰나미 한 번의 기록 */
export interface Tsunami {
  id: string
  sourceId: string
  magnitude: number
  year: number
  startedAt: number
  impacts: TsunamiImpact[]
}

/** 소행성 충돌 한 번의 기록 */
export interface Impact {
  id: string
  targetId: string
  diameterM: number
  /** 요격 후 실제로 떨어진 지름 (빗나가면 0) */
  effectiveDiameterM: number
  year: number
  startedAt: number
  // energyMt: 충돌 에너지(TNT 메가톤). blast는 폭풍, thermal은 열복사가 미치는 반경
  energyMt: number
  blastRadiusKm: number
  thermalRadiusKm: number
  // 바다에 떨어졌는지(그러면 충돌 쓰나미가 생김)
  ocean: boolean
  affectedCityIds: string[]
}

/** 지진 피해 정도: 심함 · 보통 · 내진 설계로 줄어듦 */
export type QuakeOutcome = 'severe' | 'moderate' | 'reduced'

/** 지진이 한 도시에 미친 영향 */
export interface QuakeImpact {
  cityId: string
  distanceKm: number
  outcome: QuakeOutcome
}

/** 지진 한 번의 기록 */
export interface Quake {
  id: string
  faultId: string
  magnitude: number
  year: number
  startedAt: number
  /** 건물이 크게 무너지는 반경 (km) */
  severeRadiusKm: number
  /** 강한 흔들림 반경 (km) */
  strongRadiusKm: number
  impacts: QuakeImpact[]
}

/** 태양 폭풍 세기. NOAA(미국 해양대기청)의 지자기 폭풍 등급 G3~G5와, 관측 사상 가장 셌던 1859년 캐링턴 사건급 */
export type SolarLevel = 'g3' | 'g4' | 'g5' | 'carrington'

/** 태양 폭풍이 도시의 전력망에 미친 결과: 변압기 손상(수개월 정전) · 정전(몇 시간~며칠) · 경보 덕에 막음 */
export type SolarOutcome = 'damaged' | 'outage' | 'protected'

/** 태양 폭풍이 한 도시에 미친 영향 */
export interface SolarImpact {
  cityId: string
  /** 도시의 지자기 위도 (°) */
  magLat: number
  outcome: SolarOutcome
}

/** 태양 폭풍 한 번의 기록 */
export interface SolarStorm {
  id: string
  level: SolarLevel
  year: number
  startedAt: number
  /** 오로라가 내려오는 지자기 위도 (°) */
  auroraLat: number
  /** 고장 나는 위성 수 (대략값) */
  satellitesLost: number
  impacts: SolarImpact[]
}

/** 산불 한 번의 기록 */
export interface Wildfire {
  id: string
  regionId: string
  year: number
  startedAt: number
  /** 탄 면적 (km²) */
  burnedKm2: number
  /** 지속 기간 (년) */
  durationYears: number
  /** 저절로 난 산불인지 */
  natural: boolean
}

/** 가뭄 한 번의 기록 */
export interface Drought {
  id: string
  regionId: string
  /** 1 보통 · 2 심함 · 3 극심 */
  severity: 1 | 2 | 3
  year: number
  durationYears: number
  affectedMillions: number
  /** 농작물 감소율 (%) */
  cropLoss: number
}

/** 열대 저기압(태풍·허리케인) 하나. 시간이 흐르면 움직이다가 수명이 다하면 사라집니다 */
export interface Storm {
  id: string
  lat: number
  lon: number
  /** 1~5 등급 */
  category: number
  bornYear: number
  lifeDays: number
  // 1은 북반구, −1은 남반구(회전 방향과 진행 방향이 반대)
  hemisphere: 1 | -1
  /** 전향 전 북상(남반구는 남하) 속도 (°/일) */
  poleward?: number
  /** 이미 해일 피해를 계산한 도시 */
  hitCityIds?: string[]
}

/** 추이 그래프에 찍는 점 하나(일정 간격으로 기록) */
export interface HistoryPoint {
  year: number
  seaLevel: number
  warming: number
  floodedCities: number
}

/** 도시의 침수 상태: 안전 · 위험(곧 잠김) · 구조물이 지킴 · 잠김 */
export type CityState = 'safe' | 'at-risk' | 'protected' | 'flooded'

/**
 * 세계 상태 전체. 이 객체 하나가 시뮬레이션의 "지금"입니다.
 * 화면은 이 값을 읽어 그리기만 하고, 값을 바꾸는 일은 store.ts의 동작(액션)만 합니다(단방향 흐름).
 */
export interface WorldState {
  // 지금 시각(소수 연도). running은 재생 중인지, speed는 재생 속도
  year: number
  running: boolean
  speed: SpeedId
  /** 시각 고정 속도에서 쓰는 UTC 시각 */
  heldHour: number
  // 배출 시나리오(저배출~빙상 붕괴)와 지금 해수면(m, 2020년 대비), 남은 예산(십억 달러)
  scenario: ScenarioId
  seaLevel: number
  budget: number
  // 지어진(짓는 중 포함) 구조물과, 일어난 재해들의 기록
  structures: BuiltStructure[]
  eruptions: Eruption[]
  tsunamis: Tsunami[]
  impacts: Impact[]
  quakes: Quake[]
  solarStorms: SolarStorm[]
  wildfires: Wildfire[]
  droughts: Drought[]
  storms: Storm[]
  history: HistoryPoint[]
  /** 열대 저기압 해일로 큰 피해를 입은 횟수 */
  stormDamage: number
  /** 태양 폭풍으로 변압기가 타 수개월 정전된 적 있는 도시 (최근 폭풍 기록이 지워져도 남음) */
  gridDamagedCityIds: string[]
  /** 태양 폭풍으로 고장 난 위성 수 (누적) */
  satellitesLost: number
  /** 지금까지 구조물에 쓴 예산 (십억 달러) */
  spent: number
  /** 진행 중이거나 끝난 미션 */
  mission: MissionState | null
  events: WorldEvent[]
  /** 해수면으로 잠긴 적이 있는 도시 (알림 중복 방지) */
  floodedCityIds: string[]
  selectedSiteId: string | null
  /** 육지 고도별 누적 면적 비율 (−50~205m, 1m 간격) */
  floodCurve: Float64Array | null
  nextEventId: number
  /** 시간 되감기용으로 1년마다 남긴 세계 상태(오래된 것부터). model/world/rewind.ts */
  checkpoints: Checkpoint[]
}

/**
 * 되돌릴 시점 하나: 그때의 세계 상태에서 되감아도 지금 것을 이어 쓰는 값을 뺀 것입니다.
 * 빼는 것: 추이·사건 기록(되돌린 시점까지 잘라 이어 씀), 내려받은 침수 곡선, 고른 지점, 사건 번호, 재생 여부·속도,
 * 미션(되돌리기는 미션이 없을 때만 되므로, 그만둔 미션이 시점을 따라 되살아나지 않게)
 */
export type Checkpoint = Omit<
  WorldState,
  | 'checkpoints'
  | 'history'
  | 'events'
  | 'floodCurve'
  | 'selectedSiteId'
  | 'nextEventId'
  | 'running'
  | 'speed'
  | 'mission'
>
