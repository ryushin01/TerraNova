// 시뮬레이션 상태를 "이번 프레임에 그릴 값"으로 바꾸는 곳입니다(상태 → 지구 셰이더 입력).
// 3D 장면이 매 프레임 이 함수를 불러, 재해마다 지금 어디까지 퍼졌고 얼마나 짙은지를 계산합니다.

import { IMPACT_PLUME_SECONDS } from './planet'
import type { PlanetFrame, PlumeInput } from './planet'
import { climateVisuals, TSUNAMI_SPEED_KMH } from './world/engine'
import { ashCloud, solarFade } from './world/fade'
import { isHourFrozen, SPEED_BY_ID, withUtcHour } from './world/time'
import type { WorldState } from './world/types'
import { getSite } from './site/data'
import { SOLAR_SPEC, regionOf, wildfireRadiusKm } from './world/hazards'
import {
  DAYS_PER_YEAR,
  equatorialToLatLon,
  kmToRadians,
  latLonToVector3,
  moonEquatorial,
  siderealAngle,
  subsolarPoint,
} from '@/shared/lib'
import type { Vec3 } from '@/shared/lib'

/** 쓰나미가 화면에서 퍼지는 속도: 화면의 1초가 실제 1시간 */
const TSUNAMI_HOURS_PER_SECOND = 1

/**
 * 프레임 사이에 이어 가는 값(구름이 흘러간 양과 지난 프레임의 시각).
 * 함수 밖(장면의 ref)에 두고 이 함수가 직접 고칩니다(매 프레임 새 객체를 만들지 않으려고)
 */
export interface FrameClock {
  cloudOffset: number
  lastTime: number
}

/**
 * 태양 위치를 정할 시각(소수 연도). 하루보다 빠른 속도에서는 고정해 둔 시각(heldHour)을 써서 낮·밤이 깜빡이지 않게 합니다.
 * 하늘(별·달)도 같은 시각을 써야 별 사이의 태양과 지구의 낮밤이 맞습니다
 */
export function sunYearOf(
  state: Pick<WorldState, 'speed' | 'year' | 'heldHour'>,
): number {
  return isHourFrozen(state.speed)
    ? withUtcHour(state.year, state.heldHour)
    : state.year
}

/** 하늘 층이 매 프레임 쓰는 값: 별자리가 지구에 대해 돈 각(도)과 지구 고정 좌표에서 달의 방향 */
export function buildSky(
  state: Pick<WorldState, 'speed' | 'year' | 'heldHour'>,
): { angle: number; moon: Vec3 } {
  const year = sunYearOf(state)
  const angle = siderealAngle(year)
  const { ra, dec } = moonEquatorial(year)
  return { angle, moon: latLonToVector3(equatorialToLatLon(ra, dec, angle)) }
}

/**
 * 세계 상태 → 지구 셰이더 입력.
 * nowMs는 재해 애니메이션용 실제 시각, elapsed는 장면이 시작된 뒤 흐른 시간(초)
 */
export function buildFrame(
  state: WorldState,
  nowMs: number,
  clock: FrameClock,
  elapsed: number,
): PlanetFrame {
  // 지난 프레임 뒤 흐른 시간(초). 0~0.1초로 제한합니다(쉬다가 다시 그릴 때 구름이 한 번에 휙 가지 않게)
  const dt = Math.max(0, Math.min(0.1, elapsed - clock.lastTime))
  clock.lastTime = elapsed
  // 재생 중에만 구름이 흐릅니다. 재생 속도가 빠를수록 빨리 흐르되 범위를 정해 둡니다(너무 느리면 멈춘 듯, 너무 빠르면 어지러움)
  if (state.running) {
    const daysPerSecond =
      SPEED_BY_ID[state.speed].yearsPerSecond * DAYS_PER_YEAR
    clock.cloudOffset +=
      dt * 0.0025 * Math.min(Math.max(daysPerSecond, 0.15), 40)
  }

  const sunYear = sunYearOf(state)
  const climate = climateVisuals(state)

  // 쓰나미 파면: 시작한 뒤 흐른 시간만큼 퍼진 고리
  const waves = state.tsunamis.flatMap((t) => {
    const trench = getSite(t.sourceId)
    if (!trench) return []
    // 화면에서 흐른 초 → 쓰나미의 시간(1초 = 1시간) → 퍼진 거리 → 지구 중심각
    const hours = ((nowMs - t.startedAt) / 1000) * TSUNAMI_HOURS_PER_SECOND
    const radius = kmToRadians(hours * TSUNAMI_SPEED_KMH)
    // 지구 반대편(각이 π, 180도)에 거의 닿으면 그리지 않음
    if (radius > Math.PI * 0.98) return []
    // 세기: 규모가 클수록 세고, 멀리 퍼질수록 약해짐
    const strength =
      Math.min(1, (t.magnitude - 7) / 2) * (1 - radius / Math.PI) ** 0.5
    return [{ center: latLonToVector3(trench), radius, strength }]
  })

  // 화산: 화산재 구름(셰이더가 그림)과 분출 기둥(입체 도형)을 함께 만듭니다
  const plumes: PlumeInput[] = []
  const ashes = state.eruptions.flatMap((e) => {
    const volcano = getSite(e.volcanoId)
    if (!volcano) return []
    const cloud = ashCloud(e, state.year, nowMs)
    if (!cloud) return []
    const center = latLonToVector3(volcano)
    plumes.push({
      id: e.id,
      kind: 'volcano',
      center,
      age: (nowMs - e.startedAt) / 1000,
      // 기둥 크기: 폭발 지수 2에서 0, 8에서 1
      size: (e.vei - 2) / 6,
    })
    return [
      { center, radius: kmToRadians(cloud.radiusKm), amount: cloud.amount },
    ]
  })

  // 소행성 충돌: 불덩이(입체 도형)와 잔해 구름(화산재처럼 어두운 범위)
  for (const impact of state.impacts) {
    const target = getSite(impact.targetId)
    // 요격으로 빗나간 충돌(지름 0)은 그릴 것이 없음
    if (!target || impact.effectiveDiameterM <= 0) continue
    const age = (nowMs - impact.startedAt) / 1000
    const center = latLonToVector3(target)
    // 불덩이는 25초 동안만 넘깁니다. 다 그린 뒤에도 넘기면 분출 기둥 층이 매 프레임 다시 그려져 그리기를 쉬지 못합니다
    if (age <= IMPACT_PLUME_SECONDS)
      plumes.push({
        id: impact.id,
        kind: 'impact',
        center,
        age,
        size: Math.min(1, Math.log10(impact.effectiveDiameterM / 20) / 2.7),
      })
    // 잔해 구름의 짙기: 화면 40초 뒤 20초에 걸쳐, 시뮬레이션으로는 5년에 걸쳐 사라짐(둘 중 먼저 끝나는 쪽)
    const realFade = age < 40 ? 1 : Math.max(0, 1 - (age - 40) / 20)
    const simFade = Math.max(0, 1 - (state.year - impact.year) / 5)
    const amount = 0.9 * Math.min(realFade, simFade)
    // 바다 충돌은 잔해 구름을 그리지 않음(대신 쓰나미)
    if (amount > 0 && !impact.ocean) {
      ashes.push({
        center,
        radius:
          kmToRadians(impact.thermalRadiusKm) * Math.min(1, 0.15 + age / 4),
        amount,
      })
    }
  }

  // 지진: 진앙에서 퍼지는 충격파 고리. 12초 동안만 그립니다(size는 강한 흔들림 반경, 라디안)
  for (const quake of state.quakes) {
    const fault = getSite(quake.faultId)
    if (!fault) continue
    const age = (nowMs - quake.startedAt) / 1000
    if (age > 12) continue
    plumes.push({
      id: quake.id,
      kind: 'quake',
      center: latLonToVector3(fault),
      age,
      size: kmToRadians(quake.strongRadiusKm),
    })
  }

  // 산불
  const fires = state.wildfires.flatMap((f) => {
    const region = regionOf(f.regionId)
    if (!region) return []
    // progress: 산불의 진행(0 시작, 1 끝). 시뮬레이션 시간 기준
    const progress = (state.year - f.year) / f.durationYears
    const age = (nowMs - f.startedAt) / 1000
    // 타는 중인지: 진행이 끝나지 않았거나, 직접 일으킨 산불이면 멈춘 상태에서도 화면 30초 동안은 타오름
    const burning = progress < 1 || (!f.natural && age < 30) ? 1 : 0
    // 탄 자리의 진하기: 끝난 뒤 2년에 걸쳐 옅어짐
    const scar = Math.max(0, 1 - Math.max(0, progress - 1) / 2)
    if (burning === 0 && scar <= 0) return []
    return [
      {
        center: latLonToVector3(region),
        radius: kmToRadians(wildfireRadiusKm(region, f.burnedKm2)),
        intensity: burning * Math.min(1, 0.4 + f.burnedKm2 / 20000),
        scar,
      },
    ]
  })

  // 가뭄: 빨리 나타나고(진행 초반에 금방 짙어짐) 끝날 무렵 서서히 사라짐. Math.min에 인자 셋을 주어 "가장 작은 값"으로 모양을 만듭니다
  const droughts = state.droughts.flatMap((d) => {
    const region = regionOf(d.regionId)
    if (!region) return []
    const progress = (state.year - d.year) / d.durationYears
    const amount =
      Math.min(1, progress * 8 + 0.3, (1 - progress) * 4) *
      (0.45 + d.severity * 0.18)
    return amount > 0
      ? [
          {
            center: latLonToVector3(region),
            radius: kmToRadians(region.radiusKm),
            amount,
          },
        ]
      : []
  })

  // 열대 저기압: 생겨날 때 커지고 사라질 때 줄어듦. 등급이 높을수록 크고 짙습니다
  const storms = state.storms.map((s) => {
    const ageDays = (state.year - s.bornYear) * DAYS_PER_YEAR
    const life = ageDays / s.lifeDays
    const strength =
      Math.min(1, life * 6, (1 - life) * 4) * (0.6 + s.category * 0.08)
    return {
      center: latLonToVector3(s),
      radius: kmToRadians(250 + 90 * s.category),
      strength: Math.max(0, strength),
      hemisphere: s.hemisphere,
    }
  })

  // 태양 폭풍 오로라: 가장 최근 폭풍 하나만 그립니다. 세기 변화는 world/fade.ts의 solarFade를 그대로 씁니다
  const solar = state.solarStorms.at(-1)
  // 기본값은 "오로라 없음"(세기 0, 극점)
  let aurora = { strength: 0, lat: 90 }
  if (solar) {
    const strength =
      solarFade(solar, state.year, nowMs) * SOLAR_SPEC[solar.level].glow
    if (strength > 0) aurora = { strength, lat: solar.auroraLat }
  }

  // 셰이더가 받을 수 있는 수(MAX_*)에 맞춰 뒤에서부터(최근 것) 잘라 넘깁니다
  return {
    sun: latLonToVector3(subsolarPoint(sunYear)),
    seaLevel: state.seaLevel,
    seaIceLatN: climate.seaIceLatN,
    seaIceLatS: climate.seaIceLatS,
    snowLatN: climate.snowLatN,
    snowLatS: climate.snowLatS,
    snowAltitude: climate.snowAltitude,
    aridity: climate.aridity,
    cloudCover: climate.cloudCover,
    cloudOffset: clock.cloudOffset,
    waves: waves.slice(-4),
    ashes: ashes.slice(-6),
    storms,
    plumes,
    fires: fires.slice(-6),
    droughts: droughts.slice(-4),
    aurora,
  }
}
