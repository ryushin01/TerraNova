// 전투기 편대와 함대의 대형(진형)입니다.
// 자리는 기준기(편대장·기준함)에서 본 "실제 거리(m)"로 적습니다: [오른쪽, 앞쪽].
// 실제 간격(1km 안팎)은 지구 규모에서 점 하나로 뭉쳐 보이므로, 화면에서는 표시 배율만큼 벌려 그립니다(배율은 motion.ts의 DISPLAY).

/** 자리 하나: 기준에서 오른쪽으로 몇 m, 앞쪽으로 몇 m. [right: number, forward: number]처럼 칸에 이름을 붙인 튜플입니다 */
export type Offset = [right: number, forward: number]

/** 전투기 편대 대형의 이름 */
export type FlightFormation =
  'finger-four' | 'echelon-right' | 'line-abreast' | 'trail' | 'diamond'

/** 함대 진형의 이름: 원형 · 종렬(한 줄 앞뒤) · 횡렬(옆으로 나란히) */
export type FleetFormation = 'circular' | 'column' | 'line-abreast'

/** 전투기 편대의 기본 간격(m): 전술 대형에서 윙맨이 편대장에게서 떨어지는 거리 */
export const FLIGHT_SPACING_M = 1000

// 아래 표를 짧게 쓰려고 d로 줄여 부름
const d = FLIGHT_SPACING_M

/** 4기 편대의 대형별 자리(첫 자리가 편대장) */
export const FLIGHT_FORMATIONS: Record<FlightFormation, Offset[]> = {
  // 핑거 포: 오른손 손가락 끝 모양. 2번기는 왼쪽 뒤, 3·4번기(2분대)는 오른쪽 뒤로 비스듬히
  'finger-four': [
    [0, 0],
    [-d, -d],
    [1.5 * d, -d],
    [2.5 * d, -2 * d],
  ],
  // 우측 사다리꼴: 오른쪽 뒤 45도로 한 줄
  'echelon-right': [
    [0, 0],
    [d, -d],
    [2 * d, -2 * d],
    [3 * d, -3 * d],
  ],
  // 횡대: 옆으로 나란히(서로의 뒤를 살피는 전술 횡대)
  'line-abreast': [
    [-2.25 * d, 0],
    [-0.75 * d, 0],
    [0.75 * d, 0],
    [2.25 * d, 0],
  ],
  // 종대: 한 줄로 앞뒤
  trail: [
    [0, 0],
    [0, -1.2 * d],
    [0, -2.4 * d],
    [0, -3.6 * d],
  ],
  // 마름모: 4번기가 편대장 바로 뒤
  diamond: [
    [0, 0],
    [-d, -d],
    [d, -d],
    [0, -2 * d],
  ],
}

/** 함대 진형의 간격(m) */
export const FLEET_SPACING = {
  /** 종렬·횡렬에서 이웃한 배 사이 */
  line: 1500,
  /** 원형 진형 안쪽 원 (순양함·구축함) */
  inner: 2500,
  /** 원형 진형 바깥 원 (호위함·잠수함) */
  outer: 4500,
} as const

/** 함대 진형 안에서의 역할: 중심함 · 안쪽 원 · 바깥 원 */
export type FleetRole = 'center' | 'inner' | 'outer'

/**
 * 함대 진형의 자리를 만듭니다. roles 순서대로 배 한 척씩 자리를 줍니다.
 * - 원형: 중심함(항공모함·전함) 둘레에 안쪽 원과 바깥 원으로 고르게 둡니다. 안쪽은 정면부터, 바깥은 반 칸 돌려 사이사이에 놓습니다
 * - 종렬·횡렬: 주어진 순서대로 한 줄로 세우고, 중심함이 기준점(0, 0)에 오도록 밉니다
 */
export function fleetSlots(
  formation: FleetFormation,
  roles: FleetRole[],
): Offset[] {
  if (formation === 'circular') {
    const inner = roles.filter((r) => r === 'inner').length
    const outer = roles.filter((r) => r === 'outer').length
    // 안쪽·바깥 원에서 "몇 번째 배인지" 세는 변수(ki, ko)
    let ki = 0
    let ko = 0
    return roles.map((role): Offset => {
      if (role === 'center') return [0, 0]
      const ring = role === 'inner'
      const n = ring ? inner : outer
      const k = ring ? ki++ : ko++
      // 원 위의 각: k번째 / 전체 수 × 360도. 바깥 원은 0.5칸 밀어 안쪽 배와 겹쳐 보이지 않게
      const angle = ((k + (ring ? 0 : 0.5)) / n) * 2 * Math.PI
      const r = ring ? FLEET_SPACING.inner : FLEET_SPACING.outer
      return [r * Math.sin(angle), r * Math.cos(angle)]
    })
  }
  // 중심함이 목록의 몇 번째인지(없으면 0번째를 기준으로)
  const center = Math.max(0, roles.indexOf('center'))
  return roles.map((_, k): Offset => {
    const along = (center - k) * FLEET_SPACING.line
    return formation === 'column' ? [0, along] : [-along, 0]
  })
}

/**
 * 두 대형 사이를 u(0~1)만큼 부드럽게 옮긴 자리. 대형을 바꿀 때 기체들이 순간 이동하지 않고 미끄러지듯 옮겨 갑니다.
 * out을 넘기면 그 배열에 덮어써, 매 프레임 새 배열을 만들지 않습니다
 */
export function blendOffsets(
  a: Offset[],
  b: Offset[],
  u: number,
  out: Offset[] = [],
): Offset[] {
  const t = Math.min(1, Math.max(0, u))
  // 부드러운 계단(smoothstep): 처음과 끝이 완만한 0 → 1
  const e = t * t * (3 - 2 * t)
  for (let k = 0; k < a.length; k++) {
    // `??=`: 그 칸이 비어 있을 때만 새 자리를 만듦
    out[k] ??= [0, 0]
    out[k][0] = a[k][0] + (b[k][0] - a[k][0]) * e
    out[k][1] = a[k][1] + (b[k][1] - a[k][1]) * e
  }
  out.length = a.length
  return out
}

/** 대형 전환 훈련의 지금 단계. <TName extends string>은 제네릭: 편대 대형 이름과 함대 진형 이름에 같은 타입을 쓰게 합니다 */
export interface DrillPhase<TName extends string> {
  /** 지금(또는 바꾸기 전) 진형 */
  from: TName
  /** 바꾸는 중이면 다음 진형, 아니면 from과 같음 */
  to: TName
  /** 바꾸는 진행률 (0~1) */
  u: number
  /** 다음 진형 전환까지 남은 시간 (초, 바꾸는 중이면 0) */
  untilNext: number
}

/**
 * 대형 전환 훈련의 지금 단계를 구합니다: 대형마다 holdS초 유지한 뒤 changeS초 동안 다음 대형으로 옮기고, 목록을 되풀이합니다.
 * 시각 tSec만 주면 답이 정해지는 순수 함수라, 어느 시각이든 바로 그 순간의 대형을 알 수 있습니다
 */
export function drillPhase<TName extends string>(
  sequence: readonly TName[],
  holdS: number,
  changeS: number,
  tSec: number,
): DrillPhase<TName> {
  const step = holdS + changeS
  const cycle = step * sequence.length
  // ((t % cycle) + cycle) % cycle: 음수 시각도 0~cycle 범위로 맞추는 관용구(% 는 음수에서 음수를 돌려주므로)
  const t = ((tSec % cycle) + cycle) % cycle
  const k = Math.floor(t / step)
  const inStep = t - k * step
  const from = sequence[k]
  // 아직 유지 구간이면 지금 대형 그대로
  if (inStep < holdS) return { from, to: from, u: 0, untilNext: holdS - inStep }
  return {
    from,
    to: sequence[(k + 1) % sequence.length],
    u: (inStep - holdS) / changeS,
    untilNext: 0,
  }
}
