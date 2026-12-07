// 재해가 화면에서 "얼마나 보이는지"(0~1)를 계산합니다.
// 지구 셰이더(구름을 그림)와 운항 규칙(비행기가 피해 감)이 같은 함수를 써서, 보이는 것과 규칙이 어긋나지 않습니다.
// 규칙: 화면 시간(실제 초)과 시뮬레이션 시간 중 "먼저 끝나는 쪽"에서 사라집니다.
// - 멈춰 두고 보고 있어도 일정 시간이 지나면 사라지고(화면 시간)
// - 10년 속도로 넘기면 금방 사라집니다(시뮬레이션 시간)

import { ashRadiusKm } from './engine'
import type { Eruption, SolarStorm } from './types'

/**
 * 화산재 구름의 지금 크기와 짙기. 다 사라졌으면 null.
 * - 짙기: 화면 40초 동안 짙다가 20초에 걸쳐 옅어짐. 시뮬레이션으로는 3년에 걸쳐 옅어짐
 * - 반지름: 처음에는 20% 크기에서 시작해 화면 4.8초 동안 다 퍼짐
 */
export function ashCloud(
  e: Eruption,
  year: number,
  nowMs: number,
): { radiusKm: number; amount: number } | null {
  // 분화 뒤 흐른 실제 시간(초). Math.max(0, …)는 음수가 되지 않게 하는 안전장치
  const age = Math.max(0, (nowMs - e.startedAt) / 1000)
  // 화면 시간 기준 짙기: 40초까지 1, 그 뒤 20초에 걸쳐 0으로
  const realFade = age < 40 ? 1 : Math.max(0, 1 - (age - 40) / 20)
  // 시뮬레이션 시간 기준 짙기: 3년에 걸쳐 0으로
  const simFade = Math.max(0, 1 - (year - e.year) / 3)
  // 둘 중 작은 값(먼저 끝나는 쪽)을 쓰고, 가장 짙을 때도 85%까지만
  const amount = 0.85 * Math.min(realFade, simFade)
  if (amount <= 0) return null
  return {
    radiusKm: ashRadiusKm(e.vei) * Math.min(1, 0.2 + age / 6),
    amount,
  }
}

/**
 * 태양 폭풍의 지금 세기(0~1).
 * - 화면 시간: 2초에 걸쳐 밝아져 30초 동안 유지, 그 뒤 20초에 걸쳐 사라짐
 * - 시뮬레이션 시간: 실제 폭풍은 며칠이면 끝나므로 약 11일(0.03년)에 걸쳐 사라짐
 */
export function solarFade(s: SolarStorm, year: number, nowMs: number): number {
  const age = Math.max(0, (nowMs - s.startedAt) / 1000)
  const realFade =
    age < 30 ? Math.min(1, age / 2) : Math.max(0, 1 - (age - 30) / 20)
  const simFade = Math.max(0, 1 - (year - s.year) / 0.03)
  return Math.max(0, Math.min(realFade, simFade))
}
