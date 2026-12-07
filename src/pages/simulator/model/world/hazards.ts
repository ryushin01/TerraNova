// 재해별 피해 계산입니다: 소행성 충돌, 산불, 가뭄, 지진, 태양 폭풍.
// (해수면·화산·쓰나미·열대 저기압은 engine.ts에 있습니다.)
// 모두 순수 함수이고, 숫자는 실제 연구의 경험식을 단순화한 대략값입니다.

import { CITIES, REGIONS, getSite } from '../site/data'
import type { Region } from '../site/types'
import { STRUCTURES } from '../structure/catalog'
import { isActive } from '../structure/types'
import type { BuiltStructure } from '../structure/types'
import { distanceKm } from '@/shared/lib'
import type { LatLon } from '@/shared/lib'
import type {
  Drought,
  Impact,
  QuakeImpact,
  SolarImpact,
  SolarLevel,
  Wildfire,
} from './types'

/** 그 해에 가동 중인 구조물만 고릅니다 */
function activeAt(structures: BuiltStructure[], year: number) {
  return structures.filter((s) => isActive(s, year))
}

// ── 소행성 충돌 ────────────────────────────────────────
// 소행성의 밀도(암석질), 충돌 속도, 그리고 줄(J)을 TNT 메가톤으로 바꾸는 값. 4.184e15는 4.184 × 10의 15제곱입니다
const DENSITY = 3000 // kg/m³ (암석질)
const VELOCITY = 20_000 // m/s
const JOULES_PER_MEGATON = 4.184e15

/**
 * 충돌 에너지(TNT 메가톤). 운동 에너지 = ½ × 질량 × 속도². 질량은 구의 부피(4/3·π·r³) × 밀도입니다.
 * 지름이 2배면 에너지는 8배(세제곱)가 됩니다
 */
export function impactEnergyMt(diameterM: number): number {
  const r = diameterM / 2
  const mass = DENSITY * (4 / 3) * Math.PI * r ** 3
  return (0.5 * mass * VELOCITY ** 2) / JOULES_PER_MEGATON
}

/** 건물이 무너지는 폭풍 반경(km). 에너지의 세제곱근에 비례합니다(핵폭발 연구의 경험식, 약 5psi 과압 기준) */
export function blastRadiusKm(energyMt: number): number {
  return 4.4 * Math.cbrt(energyMt)
}

/** 3도 화상을 입히는 열복사 반경(km). 폭풍 반경의 2.2배로 봅니다 */
export function thermalRadiusKm(energyMt: number): number {
  return blastRadiusKm(energyMt) * 2.2
}

/**
 * 충돌 겨울로 낮아지는 최대 기온(°C). 충돌로 솟은 먼지가 햇빛을 가립니다.
 * 지름 300m 미만은 지구 기후에 영향이 없다고 보고, 아무리 커도 8도까지만
 */
export function impactPeakCooling(diameterM: number): number {
  if (diameterM < 300) return 0
  return Math.min(8, 1.5 * (diameterM / 1000) ** 0.73)
}

/** 지난 충돌들의 냉각 효과 합. 3년마다 약 37%로 줄어듭니다. 요격으로 빗나간 충돌(지름 0)은 세지 않습니다 */
export function impactCooling(impacts: Impact[], year: number): number {
  return impacts.reduce((sum, i) => {
    const age = year - i.year
    if (age < 0 || i.effectiveDiameterM <= 0) return sum
    return sum + impactPeakCooling(i.effectiveDiameterM) * Math.exp(-age / 3)
  }, 0)
}

/**
 * 행성 방위 요격망을 거친 뒤 실제로 떨어지는 지름.
 * - 요격망이 없으면 그대로
 * - 요격망이 감당할 수 있는 크기 이하면 완전히 빗나감(0)
 * - 그보다 크면 쪼개져 절반 크기로 떨어짐
 */
export function deflectedDiameter(
  diameterM: number,
  structures: BuiltStructure[],
  year: number,
): number {
  const defense = activeAt(structures, year)
    .map((s) => STRUCTURES[s.kind].deflectDiameter ?? 0)
    .reduce((a, b) => Math.max(a, b), 0)
  if (defense === 0) return diameterM
  if (diameterM <= defense) return 0
  return diameterM / 2
}

/** 바다 충돌이 만드는 쓰나미를 "같은 높이의 파도를 내는 지진 규모"로 바꿉니다(쓰나미 계산을 그대로 다시 쓰려고) */
export function impactTsunamiMagnitude(energyMt: number): number {
  return Math.min(11.5, 7.5 + 0.5 * Math.log10(Math.max(1, energyMt)))
}

/**
 * ── 산불 ──────────────────────────────────────────────
 * 그 지역에 지은 구조물이 산불(또는 가뭄)을 줄이는 비율. key로 어느 쪽을 볼지 고릅니다.
 * STRUCTURES[s.kind][key]처럼 대괄호 안에 변수를 넣으면 이름이 변수 값인 필드를 읽습니다
 */
function regionReduction(
  regionId: string,
  key: 'fireReduction' | 'droughtReduction',
  structures: BuiltStructure[],
  year: number,
): number {
  return activeAt(structures, year)
    .filter((s) => s.siteId === regionId)
    .reduce((best, s) => Math.max(best, STRUCTURES[s.kind][key] ?? 0), 0)
}

/** 그 지역이 지금 가뭄 중인지. some은 조건에 맞는 항목이 하나라도 있으면 true */
export function isInDrought(
  regionId: string,
  droughts: Drought[],
  year: number,
): boolean {
  return droughts.some(
    (d) =>
      d.regionId === regionId &&
      year >= d.year &&
      year < d.year + d.durationYears,
  )
}

/** 산불이 태우는 면적(km²) = 기본 면적 × 더위 × 가뭄 × (1 − 구조물의 감소율) */
export function wildfireArea(
  region: Region,
  warmingC: number,
  structures: BuiltStructure[],
  year: number,
  drought: boolean,
): number {
  // 기본 면적: 지역 넓이의 5% × 그 지역이 불에 약한 정도(fireProne, 0~1)
  const base = region.radiusKm ** 2 * 0.05 * region.fireProne
  // 지금보다 1도 더워질 때마다 50% 더 탑니다
  const heat = 1 + Math.max(0, warmingC - 1.2) * 0.5
  // 가뭄 중이면 1.8배
  const dry = drought ? 1.8 : 1
  const reduction = regionReduction(
    region.id,
    'fireReduction',
    structures,
    year,
  )
  return base * heat * dry * (1 - reduction)
}

/** 화면에 그리는 산불 범위의 반경(km). 탄 면적보다 넓게(연기·영향 범위) 그리되 지역 반경을 넘지 않게 합니다 */
export function wildfireRadiusKm(region: Region, burnedKm2: number): number {
  return Math.min(region.radiusKm, Math.sqrt(burnedKm2) * 3)
}

/** 산불이 지속되는 기간(년). 0.25년 = 석 달 */
export const WILDFIRE_YEARS = 0.25
/** 동시에 타는 산불 수의 한도 */
const MAX_FIRES = 6

/**
 * 시간이 흐르는 동안 산불을 정리하고, 확률에 따라 저절로 난 산불을 더합니다.
 * 기온이 높고 가뭄이 들수록 잘 납니다
 */
export function stepWildfires(
  wildfires: Wildfire[],
  droughts: Drought[],
  structures: BuiltStructure[],
  year: number,
  dtYears: number,
  warmingC: number,
  now: number,
  random: () => number = Math.random,
): Wildfire[] {
  // 끝난 산불을 지움. 사용자가 직접 일으킨 산불(natural이 false)은 탄 자리를 보여 주려고 끝난 뒤 2년 더 남깁니다
  const kept = wildfires.filter(
    (f) => year < f.year + f.durationYears + (f.natural ? 0 : 2),
  )
  // 시간이 흐르지 않았으면(멈춤) 새 산불은 만들지 않음
  if (dtYears <= 0) return kept
  // 지금 타고 있는 산불 수
  let count = kept.filter((f) => year < f.year + f.durationYears).length
  for (const region of REGIONS) {
    if (count >= MAX_FIRES) break
    const drought = isInDrought(region.id, droughts, year)
    // 이 지역에서 1년에 산불이 날 확률
    const rate =
      region.fireProne *
      0.35 *
      (1 + Math.max(0, warmingC - 1.2) * 0.4) *
      (drought ? 2 : 1)
    // rate × dtYears: 이번 걸음(dtYears년) 동안 날 확률. 난수가 그보다 작으면 불이 납니다
    if (random() < rate * dtYears) {
      kept.push({
        id: `fire-${region.id}-${year.toFixed(4)}`,
        regionId: region.id,
        year,
        startedAt: now,
        burnedKm2:
          wildfireArea(region, warmingC, structures, year, drought) *
          (0.3 + random() * 0.5),
        durationYears: WILDFIRE_YEARS,
        natural: true,
      })
      count++
    }
  }
  return kept
}

/**
 * ── 가뭄 ──────────────────────────────────────────────
 * 가뭄 세기(1~3)별로 영향을 받는 인구 비율과 농작물 감소율(%)
 */
const DROUGHT_SHARE = { 1: 0.2, 2: 0.45, 3: 0.7 } as const
const DROUGHT_CROP_LOSS = { 1: 15, 2: 35, 3: 60 } as const

/** 가뭄 세기의 이름(한국어·영어) */
export const SEVERITY_LABEL = { 1: '보통', 2: '심함', 3: '극심' } as const
export const SEVERITY_LABEL_EN = {
  1: 'Moderate',
  2: 'Severe',
  3: 'Extreme',
} as const

/**
 * 가뭄의 영향을 계산합니다: 지속 기간, 영향 인구, 농작물 감소율.
 * 구조물(해수 담수화 등)이 줄여 주고, 더울수록 농작물 피해가 커집니다(최대 95%)
 */
export function droughtEffects(
  region: Region,
  severity: 1 | 2 | 3,
  structures: BuiltStructure[],
  year: number,
  warmingC: number,
): Pick<Drought, 'durationYears' | 'affectedMillions' | 'cropLoss'> {
  const reduction = regionReduction(
    region.id,
    'droughtReduction',
    structures,
    year,
  )
  const heat = 1 + Math.max(0, warmingC - 1.2) * 0.15
  return {
    durationYears: 1 + severity,
    affectedMillions:
      region.population * DROUGHT_SHARE[severity] * (1 - reduction),
    cropLoss: Math.min(
      95,
      DROUGHT_CROP_LOSS[severity] * heat * (1 - reduction * 0.6),
    ),
  }
}

/**
 * id가 지역이면 그 지역을, 아니면 undefined를 돌려줍니다.
 * site?.kind === 'region'으로 확인하면 타입스크립트가 그 뒤의 site를 Region 타입으로 좁혀 줍니다(구별된 유니온)
 */
export function regionOf(id: string): Region | undefined {
  const site = getSite(id)
  return site?.kind === 'region' ? site : undefined
}

/**
 * ── 지진 ──────────────────────────────────────────────
 * 건물이 크게 무너지는 반경(km). 규모가 1 커지면 약 3.2배 넓어집니다: 규모 6 약 10km, 7 약 32km, 8 약 100km
 */
export function quakeSevereRadiusKm(magnitude: number): number {
  return 10 ** (0.5 * magnitude - 2)
}

/** 강한 흔들림이 미치는 반경(km). 붕괴 반경의 2.5배 */
export function quakeStrongRadiusKm(magnitude: number): number {
  return quakeSevereRadiusKm(magnitude) * 2.5
}

/** 그 도시에 지은 내진 보강의 효과(없으면 0) */
function quakeReduction(
  cityId: string,
  structures: BuiltStructure[],
  year: number,
): number {
  return activeAt(structures, year)
    .filter((s) => s.siteId === cityId)
    .reduce(
      (best, s) => Math.max(best, STRUCTURES[s.kind].quakeReduction ?? 0),
      0,
    )
}

/** 단층 지진이 도시에 주는 피해 목록(가까운 순) */
export function quakeImpacts(
  center: { lat: number; lon: number },
  magnitude: number,
  structures: BuiltStructure[],
  year: number,
): QuakeImpact[] {
  const severe = quakeSevereRadiusKm(magnitude)
  const strong = quakeStrongRadiusKm(magnitude)
  return CITIES.flatMap((city) => {
    const d = distanceKm(center, city)
    // 강한 흔들림 반경 밖의 도시는 목록에서 뺌(flatMap에서 빈 배열을 돌려주면 그 항목이 빠집니다)
    if (d > strong) return []
    const reduced = quakeReduction(city.id, structures, year) > 0
    const raw: QuakeImpact['outcome'] = d <= severe ? 'severe' : 'moderate'
    // 내진 보강이 있으면 피해가 한 단계 내려갑니다: 심함 → 보통, 보통 → 보강으로 버팀
    const outcome: QuakeImpact['outcome'] = reduced
      ? raw === 'severe'
        ? 'moderate'
        : 'reduced'
      : raw
    return [{ cityId: city.id, distanceKm: d, outcome }]
  }).sort((a, b) => a.distanceKm - b.distanceKm)
}

/**
 * ── 태양 폭풍 ─────────────────────────────────────────
 * 지자기 북극의 위치. 지구 자기장을 막대자석 하나로 본 근사(쌍극자)이며 2025년 무렵 값입니다.
 * 지리상의 북극과 달리 캐나다 북쪽에 있어, 같은 위도라도 북미가 유럽·아시아보다 태양 폭풍에 더 약합니다
 */
export const GEOMAGNETIC_POLE: LatLon = { lat: 80.8, lon: -72.7 }

const RAD = Math.PI / 180

/**
 * 지자기 위도(도): 지자기 극에서 얼마나 가까운지. 높을수록 태양 폭풍의 영향을 크게 받습니다.
 * 구면 삼각법으로 "그 지점과 지자기 극 사이의 각"을 구해 위도로 바꿉니다
 */
export function geomagneticLatitude({ lat, lon }: LatLon): number {
  const pole = GEOMAGNETIC_POLE
  const sin =
    Math.sin(lat * RAD) * Math.sin(pole.lat * RAD) +
    Math.cos(lat * RAD) *
      Math.cos(pole.lat * RAD) *
      Math.cos((lon - pole.lon) * RAD)
  return Math.asin(Math.max(-1, Math.min(1, sin))) / RAD
}

/** 세기 목록(약한 순) */
export const SOLAR_LEVELS: SolarLevel[] = ['g3', 'g4', 'g5', 'carrington']

/** 세기 하나의 영향 범위 */
interface SolarSpec {
  /** 오로라가 내려오는 지자기 위도 (NOAA 등급표 기준) */
  auroraLat: number
  /** 이보다 지자기 위도가 높은 도시는 정전 */
  outageLat: number
  /** 이보다 높으면 변압기가 타 수개월 정전 (없으면 손상 없음) */
  damageLat: number | null
  /** 고장 나는 위성 수 (대략값) */
  satellites: number
  /** 오로라 밝기 0~1 */
  glow: number
}

/**
 * 세기별 영향(대략값). 근거: 1989년 퀘벡 정전(G5)은 지자기 위도 약 60도에서 일어났고,
 * 1859년 캐링턴 사건 때는 지자기 위도 20도대(카리브해·일본)에서도 오로라가 보였습니다
 */
export const SOLAR_SPEC: Record<SolarLevel, SolarSpec> = {
  g3: {
    auroraLat: 50,
    outageLat: 60,
    damageLat: null,
    satellites: 0,
    glow: 0.6,
  },
  g4: {
    auroraLat: 45,
    outageLat: 55,
    damageLat: null,
    satellites: 5,
    glow: 0.75,
  },
  g5: {
    auroraLat: 40,
    outageLat: 50,
    damageLat: 58,
    satellites: 40,
    glow: 0.9,
  },
  carrington: {
    auroraLat: 22,
    outageLat: 40,
    damageLat: 45,
    satellites: 600,
    glow: 1,
  },
}

/** 세기의 이름(한국어·영어) */
export const SOLAR_LABEL: Record<SolarLevel, string> = {
  g3: 'G3 강한',
  g4: 'G4 심한',
  g5: 'G5 극심한',
  carrington: '캐링턴급',
}
export const SOLAR_LABEL_EN: Record<SolarLevel, string> = {
  g3: 'Strong (G3)',
  g4: 'Severe (G4)',
  g5: 'Extreme (G5)',
  carrington: 'Carrington-class',
}

/** 우주 기상 경보망이 정전 경계를 극 쪽으로 옮기는 정도(지자기 위도, 도). 경보망이 없으면 0 */
function gridShift(structures: BuiltStructure[], year: number): number {
  return activeAt(structures, year).reduce(
    (best, s) => Math.max(best, STRUCTURES[s.kind].gridProtection ?? 0),
    0,
  )
}

/**
 * 태양 폭풍이 도시 전력망과 위성에 주는 피해(지자기 위도가 높은 순).
 * 경보망이 있으면: 하루 전에 알고 변압기를 보호해 손상이 없고, 정전 범위가 줄고, 위성 피해가 절반이 됩니다
 */
export function solarStormImpacts(
  level: SolarLevel,
  structures: BuiltStructure[],
  year: number,
): { impacts: SolarImpact[]; satellitesLost: number; auroraLat: number } {
  const spec = SOLAR_SPEC[level]
  const shift = gridShift(structures, year)
  const impacts = CITIES.flatMap((city) => {
    const magLat = geomagneticLatitude(city)
    // 남반구는 지자기 위도가 음수라 절댓값으로 비교
    const m = Math.abs(magLat)
    // 정전 경계보다 낮은 위도의 도시는 영향 없음
    if (m < spec.outageLat) return []
    // 경보망이 있으면: 옮겨진 경계 너머만 정전, 그 안쪽은 "막음".
    // 경보망이 없으면: 손상 경계 너머는 변압기 손상, 그 안쪽은 정전
    const outcome: SolarImpact['outcome'] =
      shift > 0
        ? m >= spec.outageLat + shift
          ? 'outage'
          : 'protected'
        : spec.damageLat !== null && m >= spec.damageLat
          ? 'damaged'
          : 'outage'
    return [{ cityId: city.id, magLat, outcome }]
  }).sort((a, b) => Math.abs(b.magLat) - Math.abs(a.magLat))
  return {
    impacts,
    satellitesLost:
      shift > 0 ? Math.round(spec.satellites / 2) : spec.satellites,
    auroraLat: spec.auroraLat,
  }
}
