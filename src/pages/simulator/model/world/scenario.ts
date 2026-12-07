// 온실가스 배출 시나리오와, 시나리오를 따랐을 때의 해수면·기온 곡선입니다.
// 숫자는 IPCC(기후변화에 관한 정부 간 협의체) 6차 보고서의 중앙값을 단순화한 것으로, 교육·탐색용 대략값입니다.

/** 시나리오 이름: 저배출 · 중간 · 고배출 · 빙상 붕괴 */
export type ScenarioId = 'low' | 'mid' | 'high' | 'extreme'

export interface Scenario {
  id: ScenarioId
  label: string
  labelEn: string
  // 보고서에서 쓰는 시나리오 기호(SSP = 공통 사회경제 경로)
  code: string
  /** 2100년 해수면 상승 (m, 2020년 대비) */
  rise2100: number
  /** 2100년 기온 상승 (°C, 산업화 이전 대비) */
  temp2100: number
}

/** 시나리오 표. 2100년의 해수면 상승과 기온 상승이 곡선의 끝점이 됩니다 */
export const SCENARIOS: Record<ScenarioId, Scenario> = {
  low: {
    id: 'low',
    label: '저배출',
    labelEn: 'Low',
    code: 'SSP1-2.6',
    rise2100: 0.44,
    temp2100: 1.8,
  },
  mid: {
    id: 'mid',
    label: '중간',
    labelEn: 'Middle',
    code: 'SSP2-4.5',
    rise2100: 0.56,
    temp2100: 2.7,
  },
  high: {
    id: 'high',
    label: '고배출',
    labelEn: 'High',
    code: 'SSP5-8.5',
    rise2100: 0.77,
    temp2100: 4.4,
  },
  extreme: {
    id: 'extreme',
    label: '빙상 붕괴',
    labelEn: 'Ice-sheet collapse',
    code: 'SSP5-8.5+',
    rise2100: 1.6,
    temp2100: 4.4,
  },
}

/** 곡선의 기준 연도(해수면 0m인 해) */
const REFERENCE_YEAR = 2020
/** 현재 해수면 상승 속도 (m/년) */
const CURRENT_RISE_RATE = 0.0037
/** 2020년 기온 상승 (°C) */
const CURRENT_WARMING = 1.2

/**
 * 해수면 곡선의 휘는 정도(2차 계수).
 * 해수면을 "지금 속도로 오르는 직선 + 점점 빨라지는 곡선"으로 봅니다: 상승 = 속도×t + 곡률×t².
 * 2100년에 rise2100이 되도록 곡률을 거꾸로 구합니다
 */
function curvature(scenario: Scenario): number {
  const span = 2100 - REFERENCE_YEAR
  return (scenario.rise2100 - CURRENT_RISE_RATE * span) / span ** 2
}

/** 구조물이 하나도 없을 때 시나리오만 따른 해수면(m). 2020년 이전은 0으로 봅니다 */
export function baselineSeaLevel(year: number, scenario: Scenario): number {
  const t = Math.max(0, year - REFERENCE_YEAR)
  return CURRENT_RISE_RATE * t + curvature(scenario) * t * t
}

/** 그 해의 해수면 상승 속도(m/년). 위 식을 t로 미분한 것입니다 */
export function baselineRiseRate(year: number, scenario: Scenario): number {
  const t = Math.max(0, year - REFERENCE_YEAR)
  return CURRENT_RISE_RATE + 2 * curvature(scenario) * t
}

/** 시나리오 기온 상승(°C). 2020년 값에서 2100년 값까지 직선으로 오르고, 그 뒤에도 같은 기울기로 가다 일정 수준(2.5배 지점)에서 멈춥니다 */
export function baselineWarming(year: number, scenario: Scenario): number {
  const t = Math.max(0, year - REFERENCE_YEAR) / (2100 - REFERENCE_YEAR)
  return (
    CURRENT_WARMING + (scenario.temp2100 - CURRENT_WARMING) * Math.min(t, 2.5)
  )
}
