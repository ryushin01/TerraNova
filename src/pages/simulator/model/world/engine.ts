// 세계의 "물리 법칙"을 모아 둔 계산 엔진입니다.
// 여기 있는 함수는 모두 순수 함수입니다: 상태를 받아 계산한 결과를 돌려줄 뿐, 상태를 직접 바꾸지 않습니다.
// 상태를 실제로 바꾸는 일은 store.ts가 이 함수들의 결과를 받아서 합니다. 그래서 React·브라우저 없이도 테스트할 수 있습니다(engine.test.ts).
// 숫자들은 실제 과학 자료를 단순화한 대략값이며 교육·탐색용입니다.

import { CITIES, getSite } from '../site/data'
import type { City, Strait } from '../site/types'
import { STRUCTURES, STRUCTURE_EN } from '../structure/catalog'
import { effectFactor, isActive } from '../structure/types'
import type { BuiltStructure } from '../structure/types'
import type { StructureKind } from '../structure/catalog'
import {
  DAYS_PER_YEAR,
  EARTH_LAND_AREA_KM2,
  distanceKm,
  northernSeason,
} from '@/shared/lib'
import { impactCooling, stepWildfires } from './hazards'
import { compose, names, siteName } from '../text'
import type { Text } from '../text'
import { SCENARIOS, baselineRiseRate, baselineWarming } from './scenario'
import type {
  CityState,
  Eruption,
  HistoryPoint,
  EventTone,
  Storm,
  Tsunami,
  TsunamiImpact,
  WorldState,
} from './types'

/** 해마다 들어오는 예산(십억 달러) */
const INCOME_PER_YEAR = 150
/** 시작할 때의 예산(십억 달러) */
export const START_BUDGET = 1500
/** 사건 기록은 최근 60건만 남김(끝없이 쌓이면 메모리와 그리기가 느려짐) */
const MAX_EVENTS = 60
/** 동시에 존재할 수 있는 열대 저기압 수의 한도 */
const MAX_STORMS = 8

// ── 구조물 ─────────────────────────────────────────────
// 그 해에 가동 중인(완공된) 구조물만 고릅니다. kind를 주면 그 종류만.
// 매개변수 이름 뒤의 ?는 "넘기지 않아도 됨"(선택 매개변수)입니다
function activeOf(
  structures: BuiltStructure[],
  year: number,
  kind?: StructureKind,
) {
  return structures.filter(
    (s) => isActive(s, year) && (!kind || s.kind === kind),
  )
}

/**
 * 구조물들이 해수면 상승 "속도"를 줄이는 비율의 합(0~0.8).
 * 예: 0.3이면 오르는 속도가 30% 느려집니다. 아무리 많이 지어도 80%까지만 줄어듭니다(완전히 멈출 수는 없다는 가정).
 * reduce는 배열을 하나의 값으로 접습니다: (누적값, 항목) => 새 누적값, 마지막 인자 0이 시작값
 */
export function riseReduction(
  structures: BuiltStructure[],
  year: number,
): number {
  const total = activeOf(structures, year).reduce(
    (sum, s) =>
      sum +
      // 그 구조물 종류의 감소율(없으면 0) × 효과 계수.
      // effectFactor는 완공 직후 0에서 시작해 rampYears에 걸쳐 1까지 올라갑니다(효과가 서서히 나타남)
      (STRUCTURES[s.kind].riseReduction ?? 0) *
        effectFactor(s, year, STRUCTURES[s.kind].rampYears),
    0,
  )
  return Math.min(0.8, total)
}

/** 지금의 해수면 상승 속도(m/년) = 시나리오의 속도 × (1 − 구조물의 감소율) */
export function riseRate(
  state: Pick<WorldState, 'year' | 'scenario' | 'structures'>,
): number {
  return (
    baselineRiseRate(state.year, SCENARIOS[state.scenario]) *
    (1 - riseReduction(state.structures, state.year))
  )
}

/** 그 도시가 구조물로 받는 해수면 방어 높이(m). 여러 구조물 중 가장 높은 것 하나만 칩니다(겹쳐 더해지지 않음) */
function seaProtection(
  cityId: string,
  structures: BuiltStructure[],
  year: number,
): number {
  let best = 0
  for (const s of activeOf(structures, year)) {
    const spec = STRUCTURES[s.kind]
    // 방어 높이가 없는 종류(예: 우주 차양막)는 건너뜀. continue는 "이번 바퀴는 여기까지, 다음 항목으로"
    if (!spec.seaProtection) continue
    // 그 도시에 직접 지은 구조물(방조제 등)
    if (s.siteId === cityId) best = Math.max(best, spec.seaProtection)
    // 해협 댐은 해협에 짓지만, 그 해협이 지키는 도시들(protects)을 모두 막아 줍니다
    if (s.kind === 'strait-dam') {
      const strait = getSite(s.siteId) as Strait | undefined
      if (strait?.protects.includes(cityId))
        best = Math.max(best, spec.seaProtection)
    }
  }
  return best
}

/** 그 도시가 구조물로 받는 파도(쓰나미·해일) 방어 높이(m) */
function waveProtection(
  cityId: string,
  structures: BuiltStructure[],
  year: number,
): number {
  return activeOf(structures, year)
    .filter((s) => s.siteId === cityId)
    .reduce(
      (best, s) => Math.max(best, STRUCTURES[s.kind].waveProtection ?? 0),
      0,
    )
}

/**
 * 도시의 침수 상태를 정합니다.
 * - 내륙 도시는 늘 안전
 * - 해수면이 도시 고도보다 1m 넘게 낮으면 안전, 1m 안쪽이면 위험
 * - 해수면이 도시 고도를 넘었으면: 방어 높이(원래 있던 제방 defense와 새로 지은 구조물 중 큰 쪽)가 해수면 이상이면 지킴, 아니면 잠김
 */
export function cityState(
  city: City,
  state: Pick<WorldState, 'seaLevel' | 'structures' | 'year'>,
): CityState {
  if (!city.coastal) return 'safe'
  // over: 해수면이 도시 고도를 얼마나 넘었는지(m). 음수면 아직 아래
  const over = state.seaLevel - city.elevation
  if (over <= -1) return 'safe'
  if (over <= 0) return 'at-risk'
  const protection = Math.max(
    city.defense,
    seaProtection(city.id, state.structures, state.year),
  )
  return protection >= state.seaLevel ? 'protected' : 'flooded'
}

/**
 * ── 기온 ──────────────────────────────────────────────
 * 큰 분화가 지구를 식히는 정도(°C). 키는 화산 폭발 지수(VEI).
 * 화산재와 황산 에어로졸이 햇빛을 가리기 때문입니다(1991년 피나투보 분화 뒤 약 0.4도 내려감)
 */
const VOLCANIC_COOLING: Record<number, number> = {
  4: 0.02,
  5: 0.1,
  6: 0.4,
  7: 1.0,
  8: 3.0,
}

/** 지난 분화들의 냉각 효과 합. 시간이 지나면 줄어듭니다: Math.exp(-age / 1.5)는 1.5년마다 약 37%로 줄어드는 지수 감쇠 */
function volcanicCooling(eruptions: Eruption[], year: number): number {
  return eruptions.reduce((sum, e) => {
    const age = year - e.year
    if (age < 0) return sum
    return sum + (VOLCANIC_COOLING[e.vei] ?? 0) * Math.exp(-age / 1.5)
  }, 0)
}

/**
 * 산업화 이전 대비 지구 평균기온 상승(°C)
 * = 시나리오 기온 − 구조물(우주 차양막 등)의 냉각 − 화산 냉각 − 소행성 충돌 냉각.
 * 타입의 `A & B`는 교차 타입(둘 다 만족), Partial<…>은 "있어도 되고 없어도 됨"입니다. impacts는 없으면 빈 배열로 봅니다
 */
export function warming(
  state: Pick<WorldState, 'year' | 'scenario' | 'structures' | 'eruptions'> &
    Partial<Pick<WorldState, 'impacts'>>,
): number {
  const shade = activeOf(state.structures, state.year).reduce(
    (sum, s) =>
      sum +
      (STRUCTURES[s.kind].cooling ?? 0) *
        effectFactor(s, state.year, STRUCTURES[s.kind].rampYears),
    0,
  )
  return (
    baselineWarming(state.year, SCENARIOS[state.scenario]) -
    shade -
    volcanicCooling(state.eruptions, state.year) -
    impactCooling(state.impacts ?? [], state.year)
  )
}

/**
 * ── 침수 면적 ──────────────────────────────────────────
 * 육지 고도 격자(512×256칸)에서 "고도별 누적 면적 비율" 곡선을 만듭니다.
 * - 격자 값: 0은 바다, 1~254는 고도 (값 − 51)m, 255는 204m 이상
 * - 결과 curve[i] = 고도가 (i − 50)m 미만인 육지의 비율(0~1)
 * 이 곡선을 한 번 만들어 두면, 해수면이 얼마든 "잠기는 면적"을 곱셈 한 번으로 구할 수 있습니다(매번 13만 칸을 세지 않음).
 * Uint8Array·Float64Array는 숫자만 담는 고정 길이 배열(형식화 배열)로, 일반 배열보다 빠르고 메모리를 적게 씁니다
 */
export function buildFloodCurve(
  grid: Uint8Array,
  width: number,
  height: number,
): Float64Array {
  const bins = new Float64Array(257)
  let total = 0
  for (let y = 0; y < height; y++) {
    // 이 줄(y)의 위도. 0.5를 더해 칸의 한가운데 위도를 씁니다
    const lat = 90 - ((y + 0.5) / height) * 180
    // 위도가 높을수록 한 칸이 덮는 실제 넓이가 줄어듭니다(지도는 극지방이 늘어나 보임). 코사인으로 그만큼 가중치를 줄입니다
    const weight = Math.cos((lat * Math.PI) / 180)
    for (let x = 0; x < width; x++) {
      const v = grid[y * width + x]
      // 바다는 세지 않음
      if (v === 0) continue
      total += weight
      // 그 고도의 칸에 넓이를 더함. 255(204m 이상)는 어느 칸에도 넣지 않고 전체(total)에만 셉니다
      if (v < 255) bins[v - 1 + 1] += weight
    }
  }
  // 칸별 넓이 → 누적 넓이(앞 칸들의 합)
  for (let i = 1; i < bins.length; i++) bins[i] += bins[i - 1]
  // 전체 육지 넓이로 나눠 비율(0~1)로
  if (total > 0) for (let i = 0; i < bins.length; i++) bins[i] /= total
  return bins
}

/** 해수면이 seaLevel(m)일 때 새로 잠기는 육지 면적(km²) */
export function floodedArea(curve: Float64Array, seaLevel: number): number {
  // 지금 해안선보다 낮은 땅(0m 미만)은 이미 물로 보고, 0m ~ seaLevel 구간만 셉니다.
  // at(level): 곡선에서 그 고도의 누적 비율을 읽는 안쪽 함수. 소수 고도는 이웃한 두 칸 사이를 직선으로 이어(선형 보간) 구합니다
  const at = (level: number) => {
    const pos = Math.max(0, Math.min(256, level + 50))
    const i = Math.floor(pos)
    const t = pos - i
    return i >= 256 ? curve[256] : curve[i] * (1 - t) + curve[i + 1] * t
  }
  return Math.max(0, at(seaLevel) - at(0)) * EARTH_LAND_AREA_KM2
}

/**
 * ── 화산 ──────────────────────────────────────────────
 * 폭발 지수(VEI)별 화산재가 퍼지는 반경(km)
 */
const ASH_RADIUS_KM: Record<number, number> = {
  1: 20,
  2: 40,
  3: 80,
  4: 150,
  5: 350,
  6: 700,
  7: 1500,
  8: 3000,
}

/** 폭발 지수를 1~8 정수로 맞춘 뒤 화산재 반경을 찾습니다 */
export function ashRadiusKm(vei: number): number {
  return ASH_RADIUS_KM[Math.max(1, Math.min(8, Math.round(vei)))]
}

/** 실제로 터지는 폭발 지수. 그 화산에 마그마 감압 시설이 가동 중이면 그만큼 약해집니다(가장 약해도 1) */
export function effectiveVei(
  volcanoId: string,
  requested: number,
  structures: BuiltStructure[],
  year: number,
): number {
  const reduction = activeOf(structures, year, 'magma-relief')
    .filter((s) => s.siteId === volcanoId)
    .reduce((sum, s) => sum + (STRUCTURES[s.kind].veiReduction ?? 0), 0)
  return Math.max(1, requested - reduction)
}

/** 중심에서 반경 안에 있는 도시들 */
export function citiesWithin(
  center: { lat: number; lon: number },
  radiusKm: number,
): City[] {
  return CITIES.filter((city) => distanceKm(center, city) <= radiusKm)
}

/**
 * ── 쓰나미 ────────────────────────────────────────────
 * 진원 근처의 쓰나미 높이(m). 규모가 1 커지면 약 3.2배(10의 0.5제곱) 높아집니다. 규모 8에서 6m
 */
export function sourceWaveHeight(magnitude: number): number {
  return 6 * 10 ** (0.5 * (magnitude - 8))
}

/** 쓰나미가 깊은 바다를 건너는 속도(km/h). 여객기와 비슷합니다 */
export const TSUNAMI_SPEED_KMH = 700

/** 쓰나미가 닿는 도시와 도착 시간·파도 높이·결과를 계산합니다(도달 표의 내용) */
export function tsunamiImpacts(
  sourceId: string,
  magnitude: number,
  structures: BuiltStructure[],
  year: number,
): TsunamiImpact[] {
  const trench = getSite(sourceId)
  // 쓰나미의 근원이 될 수 있는 곳만: 해구(지진)이거나 바다(소행성 충돌). 아니면 빈 목록
  if (trench?.kind !== 'trench' && trench?.kind !== 'ocean') return []
  const h0 = sourceWaveHeight(magnitude)
  // 같은 바다(basin)에 닿아 있는 도시만. 태평양 쓰나미가 대서양 도시에 가지 않게 합니다
  // 그다음 도시마다 영향을 계산하고(map), 0.5m도 안 되는 파도는 빼고(filter), 빨리 도착하는 순으로 정렬합니다(sort).
  // 이렇게 배열 메서드를 점(.)으로 이어 쓰는 것을 메서드 체이닝이라고 합니다
  return CITIES.filter((city) => city.basins.includes(trench.basin))
    .map((city) => {
      const d = distanceKm(trench, city)
      // 멀어질수록 낮아짐: 거리의 제곱근에 반비례(150km 안쪽은 진원 높이 그대로)
      const waveHeight = h0 * Math.sqrt(150 / Math.max(d, 150))
      const protection = waveProtection(city.id, structures, year)
      // 방파제가 더 높으면 막음, 3m 이상이면 큰 피해, 그 밖은 작은 피해. 삼항 연산자를 이어 쓴 것입니다
      const outcome: TsunamiImpact['outcome'] =
        waveHeight <= protection ? 'blocked' : waveHeight >= 3 ? 'hit' : 'minor'
      return {
        cityId: city.id,
        distanceKm: d,
        waveHeight,
        // 도착 시간 = 거리 ÷ 속도
        arrivalHours: d / TSUNAMI_SPEED_KMH,
        outcome,
      }
    })
    .filter((impact) => impact.waveHeight >= 0.5)
    .sort((a, b) => a.arrivalHours - b.arrivalHours)
}

/**
 * ── 기후·날씨 표현 값 ──────────────────────────────────
 * 지구 셰이더가 그림에 쓰는 기후 값들(얼음·눈이 어디까지 덮는지, 얼마나 메마른지, 구름이 얼마나 끼는지)
 */
export interface ClimateVisuals {
  warming: number
  season: number
  /** 북극 해빙 가장자리 위도 */
  seaIceLatN: number
  /** 남극 해빙 가장자리 위도 (음수) */
  seaIceLatS: number
  /** 북반구 적설선 위도 */
  snowLatN: number
  /** 남반구 적설선 위도 (음수) */
  snowLatS: number
  /** 만년설 고도 (m) */
  snowAltitude: number
  /** 건조화 정도 0~1 */
  aridity: number
  /** 구름 양 0~1 */
  cloudCover: number
}

/** 기온과 계절에서 그림용 기후 값을 계산합니다 */
export function climateVisuals(
  state: Pick<WorldState, 'year' | 'scenario' | 'structures' | 'eruptions'> &
    Partial<Pick<WorldState, 'impacts'>>,
): ClimateVisuals {
  const w = warming(state)
  const season = northernSeason(state.year)
  // 지금(2020년, +1.2도)보다 얼마나 더 더운지. 더 추워지는 쪽은 −1.5도까지만 봅니다
  const extra = Math.max(-1.5, w - 1.2)
  return {
    warming: w,
    season,
    // 해빙·적설선은 여름에 극 쪽으로 물러나고(계절), 더워질수록 더 물러납니다(extra).
    // 91도로 제한하는 까닭: 90도(극점)를 넘으면 "얼음 없음"이 되도록 여유를 둔 것
    seaIceLatN: Math.min(91, 72 + 6 * season + extra * 4),
    seaIceLatS: Math.max(-91, -(64 - 6 * season) - extra * 3),
    snowLatN: Math.min(91, 57 + 13 * season + extra * 3),
    snowLatS: Math.max(-91, -(52 - 6 * season) - extra * 3),
    snowAltitude: 5300 + extra * 200,
    aridity: Math.max(0, Math.min(1, extra / 3.5)),
    cloudCover: Math.max(0.4, Math.min(0.9, 0.62 + extra * 0.04)),
  }
}

/**
 * ── 열대 저기압 ────────────────────────────────────────
 * 열대 저기압이 생기는 바다(발생 해역). weight는 그 해역에서 생길 확률의 비중
 */
interface Basin {
  lat: [number, number]
  lon: [number, number]
  hemisphere: 1 | -1
  weight: number
}

/** 발생 해역 목록: 북서 태평양(태풍), 북동 태평양, 북대서양(허리케인), 벵골만, 남인도양, 남태평양 */
const STORM_BASINS: Basin[] = [
  { lat: [8, 20], lon: [130, 165], hemisphere: 1, weight: 0.33 },
  { lat: [9, 17], lon: [-125, -100], hemisphere: 1, weight: 0.18 },
  { lat: [10, 20], lon: [-60, -30], hemisphere: 1, weight: 0.15 },
  { lat: [9, 17], lon: [84, 92], hemisphere: 1, weight: 0.06 },
  { lat: [-17, -8], lon: [55, 100], hemisphere: -1, weight: 0.17 },
  { lat: [-18, -10], lon: [150, 180], hemisphere: -1, weight: 0.11 },
]

/** 전 세계에서 1년에 생기는 열대 저기압 수(약 85개). 기온이 지금보다 오르면 1도에 6%씩 늘어난다고 봅니다 */
function stormsPerYear(warmingC: number): number {
  return 85 * (1 + Math.max(0, warmingC - 1.2) * 0.06)
}

/**
 * 열대 저기압들을 dtYears만큼 움직이고, 새 폭풍을 확률에 따라 만듭니다.
 * random을 인자로 받는 까닭: 테스트에서 정해진 숫자를 주는 가짜 난수를 넣어 결과를 예측할 수 있게 하려는 것(기본값은 Math.random)
 */
export function stepStorms(
  storms: Storm[],
  year: number,
  dtYears: number,
  warmingC: number,
  random: () => number = Math.random,
): Storm[] {
  const dtDays = dtYears * DAYS_PER_YEAR
  // 1) 수명이 남은 폭풍만 남기고 움직임. 움직인 뒤 위도 55도를 넘은 폭풍은 소멸(마지막 filter)
  const moved = storms
    .filter((s) => (year - s.bornYear) * DAYS_PER_YEAR < s.lifeDays)
    .map((s) => {
      // 위도 25도를 넘으면 진로가 꺾입니다(전향): 그 전에는 서쪽으로(−4.5도/일), 꺾인 뒤에는 동쪽으로(+4도/일) 가며 더 빨리 극 쪽으로 올라갑니다
      const recurved = Math.abs(s.lat) > 25
      const lonSpeed = recurved ? 4 : -4.5
      let lon = s.lon + lonSpeed * dtDays
      // 경도가 ±180도를 넘으면 반대편으로 이어 줌(날짜 변경선)
      if (lon > 180) lon -= 360
      if (lon < -180) lon += 360
      const lat =
        s.lat + s.hemisphere * (recurved ? 1.6 : (s.poleward ?? 0.8)) * dtDays
      // { ...s, lat, lon }: 원래 객체를 복사하고 lat, lon만 바꾼 새 객체(원본을 고치지 않음 = 불변성)
      return { ...s, lat, lon }
    })
    .filter((s) => Math.abs(s.lat) < 55)

  // 2) 새 폭풍 만들기. expected: 이번 시간 동안 생길 것으로 기대되는 수(예: 0.3개)
  const season = northernSeason(year)
  let expected = stormsPerYear(warmingC) * dtYears
  let counter = 0
  while (expected > 0 && moved.length < MAX_STORMS) {
    // 기대 수가 0.3이면 30% 확률로 하나 생깁니다. 1 이상이면 하나를 확실히 만들고 1을 뺀 뒤 다시 봅니다
    if (random() >= Math.min(1, expected)) break
    expected -= 1
    // 해역 고르기: 0~1 난수에서 해역의 비중을 차례로 빼다가 0 이하가 되는 해역을 고릅니다(비중이 클수록 잘 뽑힘)
    let pick = random()
    const basin =
      STORM_BASINS.find((b) => {
        // 북반구는 여름·가을, 남반구는 그 반대 계절에 주로 생깁니다. 철이 아니면 비중을 15%로 줄입니다
        const active = b.hemisphere === 1 ? season > -0.2 : season < 0.2
        const w = active ? b.weight : b.weight * 0.15
        pick -= w
        return pick <= 0
      }) ?? STORM_BASINS[0]
    // 강한 폭풍(4~5등급)일 확률 15%, 더워질수록 높아짐
    const intense = random() < 0.15 + Math.max(0, warmingC - 1.2) * 0.05
    moved.push({
      id: `storm-${year.toFixed(5)}-${counter++}`,
      lat: basin.lat[0] + random() * (basin.lat[1] - basin.lat[0]),
      lon: basin.lon[0] + random() * (basin.lon[1] - basin.lon[0]),
      category: intense
        ? 4 + Math.round(random())
        : 1 + Math.floor(random() * 3),
      bornYear: year,
      lifeDays: 6 + random() * 6,
      hemisphere: basin.hemisphere,
      // 극 쪽으로 가는 속도를 폭풍마다 다르게: 일찍 북상해 꺾이는 폭풍(일본·한반도·미국 동부로)과 서쪽으로 곧장 가는 폭풍이 섞이게 합니다
      poleward: 0.5 + random() * 1.8,
    })
  }
  return moved
}

/**
 * ── 열대 저기압 상륙 ──────────────────────────────────
 * 폭풍 해일(바닷물이 밀려 올라오는 높이, m). 등급이 높을수록 높습니다
 */
export function stormSurge(category: number): number {
  return 0.5 + category * 0.9
}

/** 폭풍이 해안 도시에 영향을 주는 반경(km) */
function stormReachKm(category: number): number {
  return 120 + category * 40
}

/**
 * 폭풍이 해안 도시에 닿았는지 보고, 피해·방어 사건을 만듭니다.
 * 돌려주는 값: 갱신된 폭풍들(이미 덮친 도시 기록), 새 사건들, 피해를 입은 횟수
 */
export function stormLandfalls(
  storms: Storm[],
  state: Pick<WorldState, 'seaLevel' | 'structures' | 'year'>,
): { storms: Storm[]; events: NewEvent[]; damaged: number } {
  const events: NewEvent[] = []
  let damaged = 0
  const next = storms.map((storm) => {
    // 이미 계산한 도시 모음. Set은 "들어 있는지" 확인이 빠른 자료구조입니다
    const hit = new Set(storm.hitCityIds ?? [])
    for (const city of CITIES) {
      // 바다에 바로 닿은 도시만 봅니다. 건너뛰는 경우: 바다에 안 닿은 도시(강 하구 도시는 해일이 닿지 않음),
      // 이미 계산한 도시, 지중해 도시(지중해에는 열대 저기압이 없음)
      if (
        !city.basins.length ||
        hit.has(city.id) ||
        city.basins.includes('mediterranean')
      )
        continue
      if (distanceKm(storm, city) > stormReachKm(storm.category)) continue
      hit.add(city.id)
      // 3등급 미만은 피해를 주지 않음(지나갔다는 기록만 남김)
      if (storm.category < 3) continue
      const surge = stormSurge(storm.category)
      // 사건 기록은 4등급 이상만 남깁니다(기록이 너무 시끄러워지지 않게). 피해 횟수는 3등급부터 셉니다
      const loud = storm.category >= 4
      // 방어 높이: 원래 제방과 새 구조물은 "지금 해수면 위로 남은 높이"로 계산하고, 방파제는 그대로
      const protection = Math.max(
        city.defense - state.seaLevel,
        seaProtection(city.id, state.structures, state.year) - state.seaLevel,
        waveProtection(city.id, state.structures, state.year),
      )
      if (surge <= protection) {
        if (loud)
          events.push({
            tone: 'good',
            // compose: 한국어·영어 문장을 함께 만드는 도우미(model/text.ts). l에 언어가 들어옵니다
            text: compose((l) =>
              l === 'ko'
                ? `${storm.category}등급 열대 저기압의 해일 ${surge.toFixed(1)}m를 ${siteName(city, l)} 방어 시설이 막았습니다.`
                : `${siteName(city, l)} defenses held back a ${surge.toFixed(1)} m surge from a category ${storm.category} storm.`,
            ),
          })
      } else {
        damaged++
        if (loud)
          events.push({
            tone: 'danger',
            text: compose((l) =>
              l === 'ko'
                ? `${storm.category}등급 열대 저기압이 ${siteName(city, l)}에 상륙, 해일 ${surge.toFixed(1)}m 피해.`
                : `A category ${storm.category} storm made landfall at ${siteName(city, l)}: ${surge.toFixed(1)} m surge damage.`,
            ),
          })
      }
    }
    // 이번에 새로 닿은 도시가 없으면 원래 객체를 그대로 돌려줌(쓸데없이 새 객체를 만들지 않아 다시 그리기를 줄임)
    return hit.size === (storm.hitCityIds?.length ?? 0)
      ? storm
      : { ...storm, hitCityIds: [...hit] }
  })
  return { storms: next, events, damaged }
}

/**
 * ── 추이 기록 ─────────────────────────────────────────
 * 기록 간격(년)
 */
const HISTORY_INTERVAL = 0.1
/** 그래프의 점 수 한도 */
const MAX_HISTORY = 400

/**
 * 추이 그래프의 점을 0.1년마다 하나씩 더합니다.
 * 점이 400개를 넘으면 하나 걸러 하나씩 지워 절반으로 솎습니다(오래 재생해도 그래프가 무거워지지 않음. 마지막 점은 남김).
 * history.at(-1)은 배열의 마지막 항목입니다
 */
export function recordHistory(
  history: HistoryPoint[],
  point: HistoryPoint,
): HistoryPoint[] {
  const last = history.at(-1)
  if (last && point.year - last.year < HISTORY_INTERVAL) return history
  const next = [...history, point]
  if (next.length <= MAX_HISTORY) return next
  return next.filter((_, i) => i % 2 === 0 || i === next.length - 1)
}

/**
 * 시간이 멈춘 채 값이 바뀌었을 때(멈춘 상태에서 슬라이더로 해수면을 바꾸는 등) 그래프의 마지막 점을 고칩니다.
 * 마지막 점이 0.1년 안이면 그 점을 바꿔 끼우고, 아니면 새 점을 더합니다
 */
export function touchHistory(
  history: HistoryPoint[],
  state: Pick<
    WorldState,
    | 'year'
    | 'seaLevel'
    | 'scenario'
    | 'structures'
    | 'eruptions'
    | 'impacts'
    | 'floodedCityIds'
  >,
): HistoryPoint[] {
  const point = {
    year: state.year,
    seaLevel: state.seaLevel,
    warming: warming(state),
    floodedCities: state.floodedCityIds.length,
  }
  const last = history.at(-1)
  if (last && state.year - last.year < HISTORY_INTERVAL)
    return [...history.slice(0, -1), point]
  return [...history, point]
}

/**
 * ── 시간 진행 ──────────────────────────────────────────
 * 새로 생긴 사건(아직 번호와 연도가 붙기 전)
 */
export interface NewEvent {
  tone: EventTone
  text: Text
  /** 미션이 정해 둔 사건의 안내 (같은 순간의 재해 기록보다 먼저 쌓임) */
  mission?: boolean
}

/**
 * 시간을 한 걸음 진행한 결과: 상태에서 바뀐 부분(patch)과 새 사건들.
 * Partial<WorldState>는 WorldState의 필드 가운데 일부만 담은 객체입니다
 */
export interface StepResult {
  patch: Partial<WorldState>
  events: NewEvent[]
}

/**
 * 시간을 dtYears만큼 진행한 결과를 계산합니다. 상태를 직접 바꾸지 않고 "바뀔 값"만 돌려줍니다.
 * 재생 중에는 매 프레임(초당 60번) 불리는 시뮬레이터의 심장입니다.
 */
export function step(
  state: WorldState,
  dtYears: number,
  random: () => number = Math.random,
  now = 0,
): StepResult {
  const events: NewEvent[] = []
  // 1) 시간·해수면·예산이 흐름
  const year = state.year + dtYears
  const seaLevel = state.seaLevel + riseRate(state) * dtYears
  const budget = state.budget + INCOME_PER_YEAR * dtYears

  // 2) 이번 걸음 사이에 완공 연도를 지난 구조물이 있으면 완공 사건을 냄
  for (const s of state.structures) {
    if (s.completeYear > state.year && s.completeYear <= year) {
      const site = getSite(s.siteId)
      events.push({
        tone: 'good',
        text: compose((l) =>
          l === 'ko'
            ? `${STRUCTURES[s.kind].name}${site ? ` (${siteName(site, l)})` : ''} 완공`
            : `${STRUCTURE_EN[s.kind].name}${site ? ` (${siteName(site, l)})` : ''} completed`,
        ),
      })
    }
  }

  // 3) 새 해수면에서 새로 잠긴 도시를 찾음
  const next = { ...state, year, seaLevel }
  const flooding = detectFlooding(state.floodedCityIds, next)
  events.push(...flooding.events)

  // 4) 열대 저기압. 빠른 속도(1년·10년)에서는 한 걸음에 폭풍이 도시를 통째로 건너뛸 수 있으므로,
  // 반나절 단위의 작은 걸음으로 나눠 움직입니다(최대 400번)
  const substeps = Math.min(
    400,
    Math.max(1, Math.ceil((dtYears * DAYS_PER_YEAR) / 0.5)),
  )
  const subDt = dtYears / substeps
  // 기온 상승은 이 걸음 안에서 바뀌지 않으므로 한 번만 계산해 폭풍·산불·추이 기록이 함께 씁니다
  const warmingNow = warming(next)
  let storms = state.storms
  let stormDamage = state.stormDamage
  for (let k = 1; k <= substeps; k++) {
    const subYear = state.year + subDt * k
    storms = stepStorms(storms, subYear, subDt, warmingNow, random)
    const landfall = stormLandfalls(storms, { ...next, year: subYear })
    storms = landfall.storms
    stormDamage += landfall.damaged
    events.push(...landfall.events)
  }

  // 5) 끝난 가뭄을 지우고, 끝났다는 사건을 냄
  const droughts = state.droughts.filter((d) => year < d.year + d.durationYears)
  for (const d of state.droughts) {
    if (!droughts.includes(d)) {
      events.push({
        tone: 'info',
        text: compose((l) =>
          l === 'ko'
            ? `${siteName(d.regionId, l)} 가뭄이 끝났습니다.`
            : `The drought in ${siteName(d.regionId, l)} has ended.`,
        ),
      })
    }
  }
  // 6) 산불이 번지거나 꺼지고, 조건이 맞으면 저절로 남
  const wildfires = stepWildfires(
    state.wildfires,
    droughts,
    state.structures,
    year,
    dtYears,
    warmingNow,
    now,
    random,
  )

  // 7) 바뀐 값들을 모아 돌려줌
  return {
    patch: {
      year,
      seaLevel,
      budget,
      storms,
      stormDamage,
      history: recordHistory(state.history, {
        year,
        seaLevel,
        warming: warmingNow,
        floodedCities: flooding.floodedCityIds.length,
      }),
      wildfires,
      droughts,
      floodedCityIds: flooding.floodedCityIds,
    },
    events,
  }
}

/**
 * 지금 잠긴 도시 목록과, 이번에 새로 잠긴 도시의 알림을 만듭니다.
 * previous(전에 잠겼던 도시)에 없던 도시만 알려서 같은 도시를 되풀이해 알리지 않습니다
 */
export function detectFlooding(
  previous: string[],
  state: Pick<WorldState, 'seaLevel' | 'structures' | 'year'>,
): { floodedCityIds: string[]; events: NewEvent[] } {
  const before = new Set(previous)
  const floodedCityIds = CITIES.filter(
    (city) => cityState(city, state) === 'flooded',
  ).map((c) => c.id)
  const events = floodedCityIds
    .filter((id) => !before.has(id))
    .map((id) => ({
      // `as const`: 'danger'를 그냥 string이 아니라 정확히 'danger' 타입으로 고정
      tone: 'danger' as const,
      text: compose((l) =>
        l === 'ko'
          ? `${names(id).ko} 저지대 침수 (해수면 +${state.seaLevel.toFixed(2)}m)`
          : `Low-lying ${names(id).en} flooded (sea level +${state.seaLevel.toFixed(2)} m)`,
      ),
    }))
  return { floodedCityIds, events }
}

/** 새 사건에 번호와 연도를 붙여 사건 기록의 맨 앞에 넣습니다(최근 것이 위). 60건을 넘으면 오래된 것부터 버립니다 */
export function appendEvents(
  state: WorldState,
  events: NewEvent[],
): Pick<WorldState, 'events' | 'nextEventId'> {
  // 새 사건이 없으면 원래 배열을 그대로 돌려줌(새 배열을 만들면 구독 중인 화면이 쓸데없이 다시 그려짐)
  if (events.length === 0)
    return { events: state.events, nextEventId: state.nextEventId }
  let id = state.nextEventId
  // id++는 "지금 값을 쓰고 나서 1을 더함"
  const added = events.map((e) => ({ ...e, id: id++, year: state.year }))
  return {
    events: [...added.reverse(), ...state.events].slice(0, MAX_EVENTS),
    nextEventId: id,
  }
}

/** 도시 id 목록의 인구 합(백만 명). 도시가 아닌 지점은 세지 않습니다 */
export function totalPopulation(cityIds: string[]): number {
  return cityIds.reduce((sum, id) => {
    const site = getSite(id)
    return site?.kind === 'city' ? sum + site.population : sum
  }, 0)
}

// 다른 파일에서 이 경로로 Tsunami 타입을 가져올 수 있게 다시 내보냄
export type { Tsunami }
