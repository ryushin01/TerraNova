// 세계 상태 저장소(zustand)입니다. 시뮬레이터에서 "상태를 바꾸는 유일한 곳"입니다.
//
// 구조: 상태(WorldState) + 동작(WorldActions). 화면은 동작을 부르기만 하고(예: build, triggerQuake),
// 동작은 engine.ts·hazards.ts의 순수 함수로 결과를 계산한 뒤 set으로 상태를 바꾸고 사건 기록을 남깁니다.
// - 화면 패널은 useWorldSampled(솎아 낸 사본)로 읽습니다(sampled.ts).
// - 3D 장면은 useWorld.getState()로 매 프레임 직접 읽습니다(구독하지 않아 다시 그리지 않음).

import { create } from 'zustand'
import { getSite } from '../site/data'
import {
  STRUCTURES,
  STRUCTURE_EN,
  TARGET_LABEL,
  TARGET_LABEL_EN,
} from '../structure/catalog'
import type { StructureKind } from '../structure/catalog'
import { decimalYearToDate, formatBillions } from '@/shared/lib'
import {
  START_BUDGET,
  appendEvents,
  ashRadiusKm,
  citiesWithin,
  detectFlooding,
  effectiveVei,
  step,
  totalPopulation,
  touchHistory,
  tsunamiImpacts,
  warming,
} from './engine'
import type { NewEvent } from './engine'
import { SCENARIOS, baselineSeaLevel } from './scenario'
import type { ScenarioId } from './scenario'
import {
  SPEED_BY_ID,
  START_YEAR,
  isHourFrozen,
  utcHourOf,
  withUtcHour,
} from './time'
import type { SpeedId } from './time'
import {
  SEVERITY_LABEL,
  SEVERITY_LABEL_EN,
  SOLAR_LABEL,
  SOLAR_LABEL_EN,
  solarStormImpacts,
  WILDFIRE_YEARS,
  blastRadiusKm,
  deflectedDiameter,
  droughtEffects,
  impactEnergyMt,
  impactTsunamiMagnitude,
  isInDrought,
  quakeImpacts,
  quakeSevereRadiusKm,
  quakeStrongRadiusKm,
  regionOf,
  thermalRadiusKm,
  wildfireArea,
} from './hazards'
import { MISSION_BY_ID } from './missions'
import { both, compose, nameList, num, siteName } from '../text'
import type { Text } from '../text'
import type { Locale } from '@/shared/i18n'
import { snapshotStructures } from './snapshot'
import type { Snapshot } from './snapshot'
import type { SolarLevel, WorldState } from './types'
import { trafficConditions } from '../traffic/disruption'
import { trafficImpactText } from '../traffic/events'
import { trafficSummary } from '../traffic/summary'
import type { TrafficSummary } from '../traffic/summary'
import { findCheckpoint, historyUntil, recordCheckpoint } from './rewind'

/** 동작의 결과: 성공 여부와 사용자에게 보여 줄 글(두 언어) */
export interface ActionResult {
  ok: boolean
  message: Text
}

/** 저장소가 제공하는 동작들. 재해를 일으키는 동작의 now는 애니메이션 기준 시각으로, 테스트에서 고정된 값을 넣을 수 있게 선택 인자로 둡니다 */
interface WorldActions {
  // 시간 진행(매 프레임 불림). dtSeconds는 지난 프레임에서 흐른 실제 시간(초)
  tick: (dtSeconds: number) => void
  setRunning: (running: boolean) => void
  setSpeed: (speed: SpeedId) => void
  setHour: (hour: number) => void
  setScenario: (scenario: ScenarioId) => void
  setSeaLevel: (meters: number) => void
  build: (
    kind: StructureKind,
    siteId: string,
    options?: { instant?: boolean },
  ) => ActionResult
  triggerEruption: (
    volcanoId: string,
    vei: number,
    now?: number,
  ) => ActionResult
  triggerTsunami: (
    sourceId: string,
    magnitude: number,
    now?: number,
  ) => ActionResult
  triggerImpact: (
    targetId: string,
    diameterM: number,
    now?: number,
  ) => ActionResult
  startWildfire: (regionId: string, now?: number) => ActionResult
  triggerQuake: (
    faultId: string,
    magnitude: number,
    now?: number,
  ) => ActionResult
  startDrought: (regionId: string, severity: 1 | 2 | 3) => ActionResult
  triggerSolarStorm: (level: SolarLevel, now?: number) => ActionResult
  /** source: 어디서 불러왔는지 (예: 공유 링크) */
  loadSnapshot: (snapshot: Snapshot, source: Text) => void
  startMission: (id: string) => void
  quitMission: () => void
  select: (siteId: string | null) => void
  setFloodCurve: (curve: Float64Array) => void
  /** 남겨 둔 시점(연도)으로 되돌림. 미션 중이거나 그 시점이 없으면 false */
  rewindTo: (year: number) => boolean
  reset: () => void
}

/** 저장소 전체의 타입 = 상태 + 동작. `&`는 두 타입을 합칩니다(교차 타입) */
export type WorldStore = WorldState & WorldActions

/**
 * 처음 상태를 만듭니다. 상수가 아니라 함수인 까닭: reset·미션 시작 때마다 "새" 배열·객체가 필요합니다
 * (같은 배열을 돌려쓰면 한 판의 기록이 다음 판에 섞임)
 */
function initialState(): WorldState {
  const state: WorldState = {
    year: START_YEAR,
    running: false,
    speed: 'day',
    heldHour: utcHourOf(START_YEAR),
    scenario: 'mid',
    seaLevel: baselineSeaLevel(START_YEAR, SCENARIOS.mid),
    budget: START_BUDGET,
    structures: [],
    eruptions: [],
    tsunamis: [],
    impacts: [],
    quakes: [],
    solarStorms: [],
    wildfires: [],
    droughts: [],
    storms: [],
    events: [],
    floodedCityIds: [],
    selectedSiteId: null,
    floodCurve: null,
    nextEventId: 1,
    history: [],
    stormDamage: 0,
    gridDamagedCityIds: [],
    satellitesLost: 0,
    spent: 0,
    mission: null,
    checkpoints: [],
  }
  // 추이 그래프의 첫 점을 찍어서 돌려줌
  return { ...state, history: touchHistory([], state) }
}

/** 소행성 지름을 글로. 1000m 이상이면 km로 바꾸고, 한국어는 숫자와 단위를 붙여 쓰고(1.5km) 영어는 띄어 씁니다(1.5 km) */
export function formatDiameter(m: number, locale: Locale = 'ko'): string {
  return m >= 1000
    ? `${num(m / 1000, locale, m % 1000 ? 1 : 0)} km`.replace(
        ' km',
        locale === 'ko' ? 'km' : ' km',
      )
    : `${m}${locale === 'ko' ? 'm' : ' m'}`
}

/** 충돌 에너지를 읽기 쉬운 단위로. 영어는 megaton·gigaton·teraton, 한국어는 메가톤·억 톤·조 톤(1메가톤 = 100만 톤) */
export function formatEnergy(mt: number, locale: Locale = 'ko'): string {
  const f = (v: number) =>
    v.toLocaleString(locale === 'ko' ? 'ko-KR' : 'en-US', {
      maximumFractionDigits: 1,
    })
  if (locale === 'en') {
    if (mt >= 1e6) return `${f(mt / 1e6)} teratons of TNT`
    if (mt >= 1e3) return `${f(mt / 1e3)} gigatons of TNT`
    return `${f(mt)} megatons of TNT`
  }
  if (mt >= 1e6) return `TNT ${f(mt / 1e6)}조 톤`
  if (mt >= 100) return `TNT ${f(mt / 100)}억 톤`
  return `TNT ${f(mt)}메가톤`
}

/** 애니메이션 기준 시각(ms). 서버(사전 렌더링)에는 performance가 없을 수 있어 0으로 대신합니다 */
const nowMs = () => (typeof performance === 'undefined' ? 0 : performance.now())

// 지금 일어나는 상태 변경이 시간 진행(tick)에서 나온 것인지 표시하는 깃발. 모듈 안에 하나만 있는 변수입니다
let ticking = false

/** 지금 바뀌는 상태가 시간 진행에서 나왔는지. sampled.ts가 "바로 화면에 옮길지(사용자 조작), 모아서 옮길지(시간 진행)"를 정할 때 씁니다 */
export const isTicking = () => ticking

/**
 * 세계 저장소. create<타입>()((set, get) => …) 모양에서
 * - set: 상태를 바꿈. 객체를 주면 그 필드만 덮어쓰고(얕은 병합), 함수를 주면 지금 상태를 받아 바꿀 부분을 돌려줌
 * - get: 지금 상태를 읽음
 * 아래에서 돌려주는 객체가 저장소의 처음 내용(상태 + 동작)이 됩니다.
 */
export const useWorld = create<WorldStore>()((set, get) => {
  // 사건 기록에 새 사건을 더하는 안쪽 도우미
  const log = (events: NewEvent[]) =>
    set((state) => appendEvents(state, events))

  // 재해를 넣기 "직전"의 운항 요약. 넣은 뒤와 비교해 "여객기 3편 우회" 같은 변화를 알리려고 미리 구해 둡니다
  const trafficBefore = (now: number) =>
    trafficSummary(trafficConditions(get(), now))
  // 재해로 운항이 바뀌었으면 재해 글 끝에 운항 영향을 덧붙입니다(화면 낭독기가 한 번에 읽도록).
  // 1초 뒤(now + 1000)의 상태와 비교하는 까닭: 태양 폭풍은 처음 몇 초에 걸쳐 밝아지므로 직후에는 아직 영향이 0입니다
  const withTraffic = (
    message: Text,
    before: TrafficSummary,
    now: number,
  ): Text => {
    const after = trafficSummary(trafficConditions(get(), now + 1000))
    const impact = trafficImpactText(before, after)
    return impact
      ? { ko: `${message.ko} ${impact.ko}`, en: `${message.en} ${impact.en}` }
      : message
  }

  // 미션 처리: 예정된 날짜가 된 재해를 일으키고, 마지막 해가 되면 성공·실패를 판정합니다. 시간이 흐를 때마다 불립니다
  const runMission = () => {
    const current = get().mission
    if (current?.status !== 'active') return
    // `as … | undefined`: 표에 없는 id면 undefined가 나올 수 있음을 타입에 알려 줌(Record<string, …>은 모든 키가 있다고 가정하므로)
    const mission = MISSION_BY_ID[current.id] as
      (typeof MISSION_BY_ID)[string] | undefined
    if (!mission) return
    for (const item of mission.schedule) {
      // 이미 일어났거나 아직 날짜가 안 된 재해는 건너뜀
      if (current.firedIds.includes(item.id) || get().year < item.year) continue
      // 일어난 재해로 표시. state.mission && { … }: mission이 있을 때만 새 객체를 만들고, 없으면 null 그대로
      set((state) => ({
        mission: state.mission && {
          ...state.mission,
          firedIds: [...state.mission.firedIds, item.id],
        },
      }))
      // 며칠 만에 지나가는 사건(충돌, 태양 폭풍)은 빠른 속도에서 한순간에 끝나 보이지 않으므로 1일 속도로 늦춥니다
      const slow = item.slowDown === true && isHourFrozen(get().speed)
      log([
        {
          tone: 'warn',
          mission: true,
          text: compose((l) => {
            const notice = `${l === 'ko' ? '미션 사건' : 'Mission event'}: ${item.warning[l]}`
            if (!slow) return notice
            return l === 'ko'
              ? `${notice} 지켜볼 수 있게 1일 속도로 늦춥니다.`
              : `${notice} Slowing to 1 day per second so you can watch.`
          }),
        },
      ])
      if (slow) get().setSpeed('day')
      // 예정된 재해를 실제로 일으킴. kind를 확인하면 타입스크립트가 h의 나머지 필드(targetId 등)를 알아냅니다
      const h = item.hazard
      if (h.kind === 'impact') get().triggerImpact(h.targetId, h.diameterM)
      if (h.kind === 'tsunami') get().triggerTsunami(h.sourceId, h.magnitude)
      if (h.kind === 'eruption') get().triggerEruption(h.volcanoId, h.vei)
      if (h.kind === 'solar') get().triggerSolarStorm(h.level)
    }
    // 마지막 해가 아직 아니면 판정하지 않음
    if (get().year < mission.endYear) return
    const result = mission.evaluate(get())
    // 판정: 재생을 멈추고 성공·실패를 기록
    set((state) => ({
      running: false,
      mission: state.mission && {
        ...state.mission,
        status: result.ok ? 'success' : 'failed',
      },
    }))
    log([
      {
        tone: result.ok ? 'good' : 'danger',
        text: compose((l) =>
          l === 'ko'
            ? `미션 ${result.ok ? '성공' : '실패'}: ${mission.title.ko}. ${result.detail.ko}`
            : `Mission ${result.ok ? 'accomplished' : 'failed'}: ${mission.title.en}. ${result.detail.en}`,
        ),
      },
    ])
  }

  // 시간을 진행하고 그 사이의 사건·미션을 처리합니다
  const advance = (state: WorldState, dtSeconds: number) => {
    // 한 프레임에 최대 0.1초만 진행. 탭을 한참 떠났다 돌아오면 dtSeconds가 몇 분이 될 수 있는데, 그만큼 한 번에 건너뛰지 않게 합니다
    const dt = Math.min(dtSeconds, 0.1)
    // 실제 시간(초) × 재생 속도 = 흐를 시뮬레이션 시간(년)
    let dtYears = SPEED_BY_ID[state.speed].yearsPerSecond * dt
    // 미션 중에는 마지막 해와 "아직 일어나지 않은 예정 재해의 날짜"를 넘어가지 않게 걸음을 줄입니다.
    // 그래야 10년 속도에서도 재해가 정해진 날짜에 정확히 일어납니다
    const mission =
      state.mission?.status === 'active'
        ? MISSION_BY_ID[state.mission.id]
        : undefined
    if (mission) {
      const fired = state.mission?.firedIds ?? []
      const stop = Math.min(
        mission.endYear,
        ...mission.schedule
          .filter((item) => !fired.includes(item.id))
          .map((item) => item.year),
      )
      // 1e-9(아주 작은 수)를 더하는 까닭: 계산 오차로 날짜에 딱 못 미쳐 멈춰 버리는 일을 막음
      dtYears = Math.min(dtYears, Math.max(0, stop - state.year) + 1e-9)
    }
    // 엔진이 계산한 "바뀔 값"을 상태에 반영하고, 사건을 기록하고, 미션을 확인
    // 걸음 직전의 상태를 되돌릴 시점으로 남김(1년마다). 바뀌지 않았으면 같은 배열이라 다시 그리지 않음
    const checkpoints = recordCheckpoint(state.checkpoints, state)
    const { patch, events } = step(state, dtYears, Math.random, nowMs())
    set(checkpoints === state.checkpoints ? patch : { ...patch, checkpoints })
    log(events)
    runMission()
  }

  return {
    // 처음 상태를 펼쳐 넣고(...), 그 아래에 동작들을 정의합니다
    ...initialState(),

    // 시간 진행. 재생 중이 아니면 아무것도 하지 않습니다.
    // ticking 깃발을 켠 채 진행하고, 도중에 예외가 나도 반드시 끄도록 try/finally를 씁니다
    tick: (dtSeconds) => {
      const state = get()
      if (!state.running) return
      ticking = true
      try {
        advance(state, dtSeconds)
      } finally {
        ticking = false
      }
    },

    setRunning: (running) => set({ running }),

    // 재생 속도를 바꿈. 하루보다 빠른 속도는 "시각"을 고정하므로(time.ts), 넘어갈 때 시각을 기억하거나 되살립니다:
    // - 느린 속도 → 빠른 속도: 지금 시각을 heldHour에 기억
    // - 빠른 속도 → 느린 속도: 날짜에 기억해 둔 시각을 다시 붙임
    setSpeed: (speed) =>
      set((state) => ({
        speed,
        heldHour:
          isHourFrozen(speed) && !isHourFrozen(state.speed)
            ? utcHourOf(state.year)
            : state.heldHour,
        year:
          !isHourFrozen(speed) && isHourFrozen(state.speed)
            ? withUtcHour(state.year, state.heldHour)
            : state.year,
      })),

    // 사용자가 시각 슬라이더를 움직였을 때. 시각이 고정된 속도면 기억만 하고, 아니면 날짜의 시각을 바로 바꿉니다
    setHour: (hour) =>
      set((state) => ({
        heldHour: hour,
        year: isHourFrozen(state.speed)
          ? state.year
          : withUtcHour(state.year, hour),
      })),

    // 배출 시나리오를 바꾸고 그래프의 마지막 점을 고친 뒤 사건으로 기록
    setScenario: (scenario) => {
      set((state) => ({
        scenario,
        history: touchHistory(state.history, { ...state, scenario }),
      }))
      log([
        {
          tone: 'info',
          text: both(
            `배출 시나리오: ${SCENARIOS[scenario].label} (${SCENARIOS[scenario].code})`,
            `Emissions scenario: ${SCENARIOS[scenario].labelEn} (${SCENARIOS[scenario].code})`,
          ),
        },
      ])
    },

    // 해수면을 직접 바꿈(슬라이더). 새로 잠긴 도시를 찾아 알리고 그래프를 고칩니다
    setSeaLevel: (meters) => {
      const state = get()
      const next = { ...state, seaLevel: meters }
      const { floodedCityIds, events } = detectFlooding(
        state.floodedCityIds,
        next,
      )
      set({
        seaLevel: meters,
        floodedCityIds,
        history: touchHistory(state.history, { ...next, floodedCityIds }),
      })
      log(events)
    },

    // 구조물을 짓습니다. 차례로 확인: 지을 수 있는 곳인가 → 이미 있는가 → 예산이 되는가.
    // 하나라도 걸리면 상태를 바꾸지 않고 까닭을 돌려줍니다(일찍 돌려주기, early return)
    build: (kind, siteId, options) => {
      const state = get()
      const spec = STRUCTURES[kind]
      // 궤도(우주 차양막)나 지구 전체가 대상인 구조물은 지점이 없습니다(placeless)
      const placeless = spec.target === 'orbit' || spec.target === 'global'
      const site = placeless ? null : getSite(siteId)
      if (placeless ? siteId !== spec.target : site?.kind !== spec.target) {
        return {
          ok: false,
          message: both(
            `${spec.name}은(는) 이 위치에 지을 수 없습니다.`,
            `${STRUCTURE_EN[kind].name} can't be built here.`,
          ),
        }
      }
      if (
        state.structures.some((s) => s.kind === kind && s.siteId === siteId)
      ) {
        return {
          ok: false,
          message: both(
            `${site ? siteName(site, 'ko') : TARGET_LABEL[spec.target]}에는 이미 ${spec.name}이(가) 있습니다.`,
            `${site ? siteName(site, 'en') : TARGET_LABEL_EN[spec.target]} already has a ${STRUCTURE_EN[kind].name}.`,
          ),
        }
      }
      if (state.budget < spec.cost) {
        return {
          ok: false,
          message: both(
            `예산이 ${formatBillions(spec.cost - state.budget)} 모자랍니다. 시간을 진행하면 매년 예산이 늘어납니다.`,
            `You are ${formatBillions(spec.cost - state.budget)} short. The budget grows every year while time runs.`,
          ),
        }
      }
      // "바로 완공" 옵션은 미션 중에는 쓸 수 없습니다(미션은 공사 기간도 계획의 일부)
      const instant =
        options?.instant === true && state.mission?.status !== 'active'
      const completeYear = instant ? state.year : state.year + spec.buildYears
      // 예산을 빼고 구조물 목록에 더함. [...배열, 새항목]은 원래 배열을 고치지 않고 새 배열을 만듭니다(불변성: zustand가 "바뀜"을 알아차리려면 새 배열이어야 함)
      set({
        budget: state.budget - spec.cost,
        spent: state.spent + spec.cost,
        structures: [
          ...state.structures,
          {
            id: `${kind}-${siteId}-${state.nextEventId}`,
            kind,
            siteId,
            startYear: state.year,
            completeYear,
          },
        ],
      })
      const message = compose((l) => {
        if (l === 'ko') {
          const where = site ? `${siteName(site, l)}에 ` : ''
          return instant
            ? `${where}${spec.name}을(를) 완공했습니다.`
            : `${where}${spec.name} 건설을 시작했습니다. ${spec.buildYears}년 뒤 완공됩니다.`
        }
        const where = site ? ` in ${siteName(site, l)}` : ''
        const name = STRUCTURE_EN[kind].name
        return instant
          ? `${name} completed${where}.`
          : `Construction of ${name}${where} has begun. It will be finished in ${spec.buildYears} years.`
      })
      log([{ tone: 'good', text: message }])
      // 바로 완공했으면 침수 상태를 다시 계산(방조제가 생겨 잠긴 도시가 지켜질 수 있음)
      if (instant) get().setSeaLevel(get().seaLevel)
      return { ok: true, message }
    },

    // 화산 분화를 일으킵니다. 매개변수의 `now = nowMs()`는 기본값: 넘기지 않으면 지금 시각
    triggerEruption: (volcanoId, vei, now = nowMs()) => {
      const state = get()
      const trafficBeforeEvent = trafficBefore(now)
      const volcano = getSite(volcanoId)
      if (volcano?.kind !== 'volcano')
        return {
          ok: false,
          message: both('화산을 선택하세요.', 'Choose a volcano.'),
        }
      // 감압 시설이 있으면 약해진 실제 폭발 지수
      const effective = effectiveVei(
        volcanoId,
        vei,
        state.structures,
        state.year,
      )
      const radius = ashRadiusKm(effective)
      const affected = citiesWithin(volcano, radius).map((c) => c.id)
      set({
        eruptions: [
          // slice(-5): 뒤에서 5개만 남김. 분화 기록은 최근 6개까지만 둡니다(오래된 구름은 이미 사라졌고, 셰이더가 받을 수 있는 수에도 한도가 있음)
          ...state.eruptions.slice(-5),
          {
            id: `eruption-${state.nextEventId}`,
            volcanoId,
            requestedVei: vei,
            vei: effective,
            year: state.year,
            startedAt: now,
            ashRadiusKm: radius,
            affectedCityIds: affected,
          },
        ],
      })
      // 영향 인구(백만 명)를 소수 한 자리 글로
      const pop = totalPopulation(affected).toFixed(1)
      const message = compose((l) => {
        const name = siteName(volcano, l)
        const r = num(radius, l)
        if (l === 'ko') {
          const reduced =
            effective < vei ? ` (감압 시추로 VEI ${vei} → ${effective})` : ''
          const people = affected.length
            ? ` 화산재 반경 ${r}km 안 도시 ${affected.length}곳, 약 ${pop}백만 명 영향.`
            : ` 화산재 반경 ${r}km 안에 주요 도시는 없습니다.`
          return `${name} 분화, VEI ${effective}${reduced}.${people}`
        }
        const reduced =
          effective < vei
            ? ` (relief drilling lowered VEI ${vei} → ${effective})`
            : ''
        const people = affected.length
          ? ` ${affected.length} cities and about ${pop} million people within the ${r} km ash radius.`
          : ` No major city within the ${r} km ash radius.`
        return `${name} erupts at VEI ${effective}${reduced}.${people}`
      })
      const text = withTraffic(message, trafficBeforeEvent, now)
      // 폭발 지수 6 이상은 "위험", 그 밖은 "주의"로 기록
      log([{ tone: effective >= 6 ? 'danger' : 'warn', text }])
      return { ok: true, message: text }
    },

    // 해구 지진으로 쓰나미를 일으킵니다
    triggerTsunami: (sourceId, magnitude, now = nowMs()) => {
      const state = get()
      const trafficBeforeEvent = trafficBefore(now)
      const trench = getSite(sourceId)
      if (trench?.kind !== 'trench')
        return {
          ok: false,
          message: both('해구를 선택하세요.', 'Choose a trench.'),
        }
      const impacts = tsunamiImpacts(
        sourceId,
        magnitude,
        state.structures,
        state.year,
      )
      set({
        tsunamis: [
          ...state.tsunamis.slice(-3),
          {
            id: `tsunami-${state.nextEventId}`,
            sourceId,
            magnitude,
            year: state.year,
            startedAt: now,
            impacts,
          },
        ],
      })
      const hit = impacts.filter((i) => i.outcome === 'hit')
      const blocked = impacts.filter((i) => i.outcome === 'blocked')
      // hit[0]은 배열이 비어 있으면 undefined인데 타입은 그렇게 추론되지 않아, 직접 "없을 수도 있음"을 알려 줍니다
      const first = hit[0] as (typeof hit)[number] | undefined
      const message = compose((l) =>
        l === 'ko'
          ? `${siteName(trench, l)} 규모 ${magnitude.toFixed(1)} 지진, 쓰나미 발생. ` +
            `큰 피해 ${hit.length}곳${first ? ` (가장 먼저 ${siteName(first.cityId, l)}, 약 ${first.arrivalHours.toFixed(1)}시간 뒤 ${first.waveHeight.toFixed(1)}m)` : ''}` +
            `, 방벽으로 막은 곳 ${blocked.length}곳.`
          : `M${magnitude.toFixed(1)} earthquake on the ${siteName(trench, l)} triggers a tsunami. ` +
            `${hit.length} cities badly hit${first ? ` (first: ${siteName(first.cityId, l)} in about ${first.arrivalHours.toFixed(1)} h, ${first.waveHeight.toFixed(1)} m)` : ''}` +
            `, ${blocked.length} protected by barriers.`,
      )
      const text = withTraffic(message, trafficBeforeEvent, now)
      log([{ tone: hit.length ? 'danger' : 'warn', text }])
      return { ok: true, message: text }
    },

    // 소행성을 떨어뜨립니다
    triggerImpact: (targetId, diameterM, now = nowMs()) => {
      const state = get()
      const trafficBeforeEvent = trafficBefore(now)
      const target = getSite(targetId)
      if (!target)
        return {
          ok: false,
          message: both('충돌 지점을 선택하세요.', 'Choose an impact site.'),
        }
      const effective = deflectedDiameter(
        diameterM,
        state.structures,
        state.year,
      )
      // 요격망이 완전히 빗나가게 했으면: 피해 없는 기록만 남기고 끝(미션 판정에서 "막았다"를 알 수 있게 기록은 남김)
      if (effective === 0) {
        const message = both(
          `지름 ${formatDiameter(diameterM)} 소행성을 행성 방위 요격망이 궤도를 바꿔 빗나가게 했습니다.`,
          `The planetary defense network deflected the ${formatDiameter(diameterM, 'en')} asteroid.`,
        )
        set({
          impacts: [
            ...state.impacts.slice(-3),
            {
              id: `impact-${state.nextEventId}`,
              targetId,
              diameterM,
              effectiveDiameterM: 0,
              year: state.year,
              startedAt: now,
              energyMt: 0,
              blastRadiusKm: 0,
              thermalRadiusKm: 0,
              ocean: target.kind === 'ocean',
              affectedCityIds: [],
            },
          ],
        })
        log([{ tone: 'good', text: message }])
        return { ok: true, message }
      }
      // 에너지 → 폭풍 반경·열복사 반경 → 그 안의 도시
      const energyMt = impactEnergyMt(effective)
      const blast = blastRadiusKm(energyMt)
      const thermal = thermalRadiusKm(energyMt)
      const affected = citiesWithin(target, thermal).map((c) => c.id)
      const ocean = target.kind === 'ocean'
      const id = `impact-${state.nextEventId}`
      set({
        impacts: [
          ...state.impacts.slice(-3),
          {
            id,
            targetId,
            diameterM,
            effectiveDiameterM: effective,
            year: state.year,
            startedAt: now,
            energyMt,
            blastRadiusKm: blast,
            thermalRadiusKm: thermal,
            ocean,
            affectedCityIds: affected,
          },
        ],
      })
      // 바다에 떨어졌으면 충돌 쓰나미도 함께 일으킴. null은 "쓰나미 없음"(육지 충돌)
      let tsunamiHits: number | null = null
      if (ocean) {
        const magnitude = impactTsunamiMagnitude(energyMt)
        const impacts = tsunamiImpacts(
          targetId,
          magnitude,
          state.structures,
          state.year,
        )
        set({
          tsunamis: [
            // 여기서는 state가 아니라 get()으로 다시 읽습니다: 바로 위의 set으로 상태가 바뀌었을 수 있으므로 최신 값을 써야 합니다
            ...get().tsunamis.slice(-3),
            {
              id: `tsunami-${id}`,
              sourceId: targetId,
              magnitude,
              year: state.year,
              startedAt: now,
              impacts,
            },
          ],
        })
        tsunamiHits = impacts.filter((i) => i.outcome === 'hit').length
      }
      const pop = totalPopulation(affected).toFixed(1)
      const message = compose((l) => {
        const name = siteName(target, l)
        const size = formatDiameter(diameterM, l)
        if (l === 'ko') {
          const reduced =
            effective < diameterM
              ? ` (요격으로 ${formatDiameter(effective)}로 줄어듦)`
              : ''
          const people = affected.length
            ? ` 열복사 반경 ${num(thermal, l)}km 안 도시 ${affected.length}곳, 약 ${pop}백만 명 피해.`
            : ` 폭풍 반경 ${num(blast, l)}km 안에 주요 도시는 없습니다.`
          const wave =
            tsunamiHits === null
              ? ''
              : ` 충돌 쓰나미가 도시 ${tsunamiHits}곳을 덮칩니다.`
          return `${name}에 지름 ${size} 소행성 충돌${reduced}, 약 ${formatEnergy(energyMt)}.${people}${wave}`
        }
        const reduced =
          effective < diameterM
            ? ` (interception cut it to ${formatDiameter(effective, l)})`
            : ''
        const people = affected.length
          ? ` ${affected.length} cities and about ${pop} million people inside the ${num(thermal, l)} km thermal radius.`
          : ` No major city inside the ${num(blast, l)} km blast radius.`
        const wave =
          tsunamiHits === null
            ? ''
            : ` The impact tsunami strikes ${tsunamiHits} cities.`
        return `A ${size} asteroid hits ${name}${reduced}: about ${formatEnergy(energyMt, l)}.${people}${wave}`
      })
      const text = withTraffic(message, trafficBeforeEvent, now)
      // 지름 140m 이상(도시 하나를 파괴할 크기)은 "위험"
      log([{ tone: effective >= 140 ? 'danger' : 'warn', text }])
      return { ok: true, message: text }
    },

    // 지역에 산불을 일으킵니다
    startWildfire: (regionId, now = nowMs()) => {
      const state = get()
      const region = regionOf(regionId)
      if (!region)
        return {
          ok: false,
          message: both('지역을 선택하세요.', 'Choose a region.'),
        }
      const drought = isInDrought(regionId, state.droughts, state.year)
      const burnedKm2 = wildfireArea(
        region,
        warming(state),
        state.structures,
        state.year,
        drought,
      )
      set({
        wildfires: [
          ...state.wildfires.slice(-7),
          {
            id: `fire-${state.nextEventId}`,
            regionId,
            year: state.year,
            startedAt: now,
            burnedKm2,
            durationYears: WILDFIRE_YEARS,
            natural: false,
          },
        ],
      })
      // 연기의 영향을 받는 인구를 지역 인구의 30%로 봄
      const smoke = region.population * 0.3
      const message = compose((l) =>
        l === 'ko'
          ? `${siteName(region, l)} 대형 산불, 약 ${num(burnedKm2, l)}km² 소실${drought ? ' (가뭄으로 커짐)' : ''}. 연기 영향 약 ${smoke.toFixed(1)}백만 명.`
          : `Major wildfire in ${siteName(region, l)}: about ${num(burnedKm2, l)} km² burned${drought ? ' (worse because of drought)' : ''}. Smoke affects about ${smoke.toFixed(1)} million people.`,
      )
      log([{ tone: 'warn', text: message }])
      return { ok: true, message }
    },

    // 단층 지진을 일으킵니다
    triggerQuake: (faultId, magnitude, now = nowMs()) => {
      const state = get()
      const trafficBeforeEvent = trafficBefore(now)
      const fault = getSite(faultId)
      if (fault?.kind !== 'fault')
        return {
          ok: false,
          message: both('단층을 선택하세요.', 'Choose a fault.'),
        }
      const impacts = quakeImpacts(
        fault,
        magnitude,
        state.structures,
        state.year,
      )
      set({
        quakes: [
          ...state.quakes.slice(-3),
          {
            id: `quake-${state.nextEventId}`,
            faultId,
            magnitude,
            year: state.year,
            startedAt: now,
            severeRadiusKm: quakeSevereRadiusKm(magnitude),
            strongRadiusKm: quakeStrongRadiusKm(magnitude),
            impacts,
          },
        ],
      })
      const severe = impacts.filter((i) => i.outcome === 'severe')
      const reduced = impacts.filter((i) => i.outcome === 'reduced')
      const pop = totalPopulation(impacts.map((i) => i.cityId)).toFixed(1)
      const message = compose((l) => {
        // 도시 id 목록을 "서울, 부산"처럼 이름으로 잇는 안쪽 도우미
        const list = (items: typeof impacts) =>
          nameList(
            items.map((i) => i.cityId),
            l,
          )
        const name = siteName(fault, l)
        if (l === 'ko') {
          if (!impacts.length)
            return `${name} 규모 ${magnitude.toFixed(1)} 지진. 강한 흔들림 범위 안에 주요 도시는 없습니다.`
          return (
            `${name} 규모 ${magnitude.toFixed(1)} 지진. 큰 피해 ${severe.length}곳${severe.length ? ` (${list(severe)})` : ''}, 흔들림 ${impacts.length}곳, 약 ${pop}백만 명 영향` +
            (reduced.length
              ? `. 내진 보강으로 버틴 곳: ${list(reduced)}`
              : '') +
            '.'
          )
        }
        if (!impacts.length)
          return `M${magnitude.toFixed(1)} earthquake on the ${name}. No major city within strong shaking.`
        return (
          `M${magnitude.toFixed(1)} earthquake on the ${name}. ${severe.length} cities badly damaged${severe.length ? ` (${list(severe)})` : ''}, ${impacts.length} shaken, about ${pop} million people affected` +
          (reduced.length
            ? `. Held up thanks to retrofits: ${list(reduced)}`
            : '') +
          '.'
        )
      })
      const text = withTraffic(message, trafficBeforeEvent, now)
      log([{ tone: severe.length ? 'danger' : 'warn', text }])
      return { ok: true, message: text }
    },

    // 지역에 가뭄을 일으킵니다. 이미 가뭄 중이면 거절
    startDrought: (regionId, severity) => {
      const state = get()
      const region = regionOf(regionId)
      if (!region)
        return {
          ok: false,
          message: both('지역을 선택하세요.', 'Choose a region.'),
        }
      if (isInDrought(regionId, state.droughts, state.year)) {
        return {
          ok: false,
          message: both(
            `${siteName(region, 'ko')}은(는) 이미 가뭄 중입니다.`,
            `${siteName(region, 'en')} is already in drought.`,
          ),
        }
      }
      const effects = droughtEffects(
        region,
        severity,
        state.structures,
        state.year,
        warming(state),
      )
      set({
        droughts: [
          ...state.droughts,
          {
            id: `drought-${state.nextEventId}`,
            regionId,
            severity,
            year: state.year,
            // ...effects: 계산한 지속 기간·영향 인구·농작물 감소율을 그대로 펼쳐 넣음
            ...effects,
          },
        ],
      })
      const message = compose((l) =>
        l === 'ko'
          ? `${siteName(region, l)} ${SEVERITY_LABEL[severity]} 가뭄 ${effects.durationYears}년. 약 ${effects.affectedMillions.toFixed(1)}백만 명 물 부족, 농작물 ${Math.round(effects.cropLoss)}% 감소.`
          : `${SEVERITY_LABEL_EN[severity]} drought in ${siteName(region, l)} for ${effects.durationYears} years. About ${effects.affectedMillions.toFixed(1)} million people short of water, crops down ${Math.round(effects.cropLoss)}%.`,
      )
      log([{ tone: severity >= 3 ? 'danger' : 'warn', text: message }])
      return { ok: true, message }
    },

    // 태양 폭풍을 일으킵니다
    triggerSolarStorm: (level, now = nowMs()) => {
      const state = get()
      const trafficBeforeEvent = trafficBefore(now)
      const { impacts, satellitesLost, auroraLat } = solarStormImpacts(
        level,
        state.structures,
        state.year,
      )
      const damaged = impacts.filter((i) => i.outcome === 'damaged')
      set({
        // 변압기가 탄 도시 목록에 더함. Set으로 한 번 감싸 같은 도시가 두 번 들어가지 않게 합니다
        gridDamagedCityIds: [
          ...new Set([
            ...state.gridDamagedCityIds,
            ...damaged.map((i) => i.cityId),
          ]),
        ],
        satellitesLost: state.satellitesLost + satellitesLost,
        solarStorms: [
          ...state.solarStorms.slice(-2),
          {
            id: `solar-${state.nextEventId}`,
            level,
            year: state.year,
            startedAt: now,
            auroraLat,
            satellitesLost,
            impacts,
          },
        ],
      })
      // dark: 전기가 나간 도시(정전 + 변압기 손상). saved: 경보망이 지킨 도시
      const dark = impacts.filter((i) => i.outcome !== 'protected')
      const saved = impacts.filter((i) => i.outcome === 'protected')
      const pop = totalPopulation(dark.map((i) => i.cityId)).toFixed(1)
      const message = compose((l) => {
        const list = (items: typeof impacts) =>
          nameList(
            items.map((i) => i.cityId),
            l,
          )
        if (l === 'ko') {
          const grid = dark.length
            ? ` 정전 ${dark.length}곳${damaged.length ? `, 그중 변압기 손상 ${damaged.length}곳 (${list(damaged)})` : ''}, 약 ${pop}백만 명 영향.`
            : ' 정전된 주요 도시는 없습니다.'
          const shield = saved.length
            ? ` 우주 기상 경보망으로 막은 곳: ${list(saved)}.`
            : ''
          const sats = satellitesLost
            ? ` 위성 약 ${satellitesLost}기 고장.`
            : ''
          return `${SOLAR_LABEL[level]} 태양 폭풍. 오로라가 지자기 위도 ${auroraLat}°까지 내려옵니다.${grid}${shield}${sats}`
        }
        const grid = dark.length
          ? ` Blackouts in ${dark.length} cities${damaged.length ? `, transformers burned out in ${damaged.length} (${list(damaged)})` : ''}, about ${pop} million people affected.`
          : ' No major city loses power.'
        const shield = saved.length
          ? ` The space weather shield protected ${list(saved)}.`
          : ''
        const sats = satellitesLost
          ? ` About ${satellitesLost} satellites fail.`
          : ''
        return `${SOLAR_LABEL_EN[level]} solar storm. Aurora reaches down to ${auroraLat}° magnetic latitude.${grid}${shield}${sats}`
      })
      const text = withTraffic(message, trafficBeforeEvent, now)
      log([
        {
          tone: damaged.length || level === 'carrington' ? 'danger' : 'warn',
          text,
        },
      ])
      return { ok: true, message: text }
    },

    // 저장한 시나리오나 공유 링크의 스냅숏으로 세계를 다시 만듭니다.
    // 처음 상태에서 시작해 스냅숏의 값만 덮어쓰므로, 재해 기록·사건 기록·미션은 비워집니다
    loadSnapshot: (snapshot, source) => {
      // 침수 곡선(고도 자료)은 내려받은 것이므로 지우지 않고 넘겨받음
      const curve = get().floodCurve
      const structures = snapshotStructures(snapshot)
      const base = {
        ...initialState(),
        floodCurve: curve,
        scenario: snapshot.scenario,
        year: snapshot.year,
        seaLevel: snapshot.seaLevel,
        budget: snapshot.budget,
        speed: snapshot.speed,
        heldHour: snapshot.heldHour,
        selectedSiteId: snapshot.selectedSiteId,
        structures,
      }
      const { floodedCityIds } = detectFlooding([], base)
      set({
        ...base,
        floodedCityIds,
        history: touchHistory([], { ...base, floodedCityIds }),
      })
      log([
        {
          tone: 'info',
          text: both(
            `${source.ko} 시나리오를 불러왔습니다.`,
            `Loaded the scenario from ${source.en}.`,
          ),
        },
      ])
    },

    // 미션을 시작합니다: 미션이 정한 시나리오·예산으로 세계를 처음부터 다시 만듭니다
    startMission: (id) => {
      const mission = MISSION_BY_ID[id] as
        (typeof MISSION_BY_ID)[string] | undefined
      if (!mission) return
      const base = initialState()
      const state: WorldState = {
        ...base,
        floodCurve: get().floodCurve,
        scenario: mission.scenario,
        budget: mission.budget,
        seaLevel: baselineSeaLevel(base.year, SCENARIOS[mission.scenario]),
        mission: { id, status: 'active', firedIds: [] },
      }
      set({ ...state, history: touchHistory([], state) })
      log([
        {
          tone: 'info',
          text: both(
            `미션 시작: ${mission.title.ko}. 목표: ${mission.goal.ko}`,
            `Mission started: ${mission.title.en}. Goal: ${mission.goal.en}`,
          ),
        },
      ])
    },

    // 미션을 그만둡니다. 세계는 그대로 두고 미션만 없애 자유롭게 이어 갑니다
    quitMission: () => {
      const mission = get().mission
      if (!mission) return
      set({ mission: null })
      log([
        {
          tone: 'info',
          text: both(
            '미션을 그만두었습니다. 지금 상태에서 자유롭게 이어 갑니다.',
            'Mission abandoned. Carry on freely from here.',
          ),
        },
      ])
    },

    // 지점을 고름(null이면 선택 해제)
    select: (siteId) => set({ selectedSiteId: siteId }),

    // 내려받은 침수 곡선을 넣음
    setFloodCurve: (floodCurve) => set({ floodCurve }),

    // 남겨 둔 시점으로 되돌립니다. 그 시점 뒤의 추이 기록과 시점은 지우고(아직 일어나지 않은 일), 사건 기록은 남겨 "되돌렸다"를 덧붙입니다.
    // 미션 중에는 막습니다: 실패한 뒤 되돌려 다시 하면 미션 판정이 뜻을 잃기 때문입니다(미션을 그만두면 되돌릴 수 있음)
    rewindTo: (year) => {
      const state = get()
      if (state.mission) return false
      const checkpoint = findCheckpoint(state.checkpoints, year)
      if (!checkpoint) return false
      set({
        // 시점에 담긴 값(해수면·예산·구조물·재해·도시 상태)을 그대로 덮어씀
        ...checkpoint,
        // 되돌린 뒤 바로 흘러가 버리지 않게 멈춤
        running: false,
        // 고른 시점과 그 뒤 시점은 지움: 다시 재생하면 고른 시점부터 새로 남음
        checkpoints: state.checkpoints.filter((c) => c.year < checkpoint.year),
        // 추이 그래프는 고른 시점까지 자르고, 그 시점의 값을 마지막 점으로 찍음
        history: touchHistory(
          historyUntil(state.history, checkpoint.year),
          checkpoint,
        ),
      })
      // 사건 기록에 "몇 년 몇 월로 되돌렸는지"를 두 언어로 남김(소수 연도 → 날짜)
      const date = decimalYearToDate(checkpoint.year)
      const y = date.getUTCFullYear()
      const m = date.getUTCMonth() + 1
      log([
        {
          tone: 'info',
          text: both(
            `${y}년 ${m}월로 되돌렸습니다. 그 뒤의 기록은 지웠습니다.`,
            `Rewound to ${date.toLocaleString('en', { month: 'long', timeZone: 'UTC' })} ${y}. Later records were cleared.`,
          ),
        },
      ])
      return true
    },

    // 처음으로 되돌림(침수 곡선은 유지)
    reset: () => {
      const curve = get().floodCurve
      set({ ...initialState(), floodCurve: curve })
      log([
        {
          tone: 'info',
          text: both(
            '시뮬레이션을 처음 상태로 되돌렸습니다.',
            'The simulation was reset.',
          ),
        },
      ])
    },
  }
})
