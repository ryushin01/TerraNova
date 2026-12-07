// 인구 이동 흐름을 추정합니다: 어느 도시에서 어느 도시로 몇 명이 옮겨 가는지.
// 두 가지 흐름이 있습니다: 해수면으로 잠긴 도시를 떠나는 이주(오래감)와 재해 직후의 임시 피난(60초 뒤 사라짐).
// 실제 이주는 훨씬 복잡합니다. 여기서는 "가까운 안전한 도시 두 곳으로 6:4"라는 단순한 가정을 씁니다.

import { distanceKm } from '@/shared/lib'
import { TRANSIENT_MS } from '../render'
import { CITIES } from '../site/data'
import type { City } from '../site/types'
import { cityStates } from '../world/selectors'
import type { WorldState } from '../world/types'

/** 흐름의 종류. sea는 해수면으로 잠긴 도시를 떠나는 이주, disaster는 재해 직후의 임시 피난 */
export type FlowKind = 'sea' | 'disaster'

/** 흐름 하나: 어디서(from) 어디로(to) 몇 백만 명 */
export interface MigrationFlow {
  from: string
  to: string
  /** 백만 명 (단순 추정) */
  millions: number
  kind: FlowKind
}

/** 재해로 큰 피해를 입은 도시에서 임시로 피난하는 인구의 비율(5%, 단순 가정) */
export const EVACUATION_SHARE = 0.05

/**
 * 해수면으로 잠긴 도시를 떠나는 인구(백만 명): 인구의 15%에서 시작해, 물이 1m 더 찰 때마다 8%씩 늘고 100%를 넘지 않습니다.
 * 상태판(HUD)의 이주 추정과 같은 식을 써서 두 숫자가 맞습니다
 */
export function displacedFromFlooding(city: City, seaLevel: number): number {
  return (
    city.population * Math.min(1, 0.15 + (seaLevel - city.elevation) * 0.08)
  )
}

/** 이 계산에 필요한 세계 상태의 필드만 고른 타입 */
type MigrationWorld = Pick<
  WorldState,
  | 'seaLevel'
  | 'structures'
  | 'year'
  | 'tsunamis'
  | 'quakes'
  | 'impacts'
  | 'eruptions'
>

/**
 * 재해 효과가 이어지는 동안(시작 뒤 60초) 큰 피해를 입은 도시들.
 * 쓰나미는 '큰 피해', 지진은 '심함'인 도시, 소행성·분화는 영향 반경 안의 도시를 셉니다
 */
function disasterHitCities(world: MigrationWorld, nowMs: number): Set<string> {
  const recent = (startedAt: number) => nowMs - startedAt < TRANSIENT_MS
  const hit = new Set<string>()
  for (const t of world.tsunamis)
    if (recent(t.startedAt))
      for (const i of t.impacts) if (i.outcome === 'hit') hit.add(i.cityId)
  for (const q of world.quakes)
    if (recent(q.startedAt))
      for (const i of q.impacts) if (i.outcome === 'severe') hit.add(i.cityId)
  for (const i of world.impacts)
    if (recent(i.startedAt)) for (const id of i.affectedCityIds) hit.add(id)
  for (const e of world.eruptions)
    if (recent(e.startedAt)) for (const id of e.affectedCityIds) hit.add(id)
  return hit
}

/**
 * 가장 가까운 안전한 도시 두 곳. 같은 권역을 먼저 찾고, 없으면 어디든.
 * [...배열].sort: sort는 원래 배열을 고치므로 복사본을 만들어 정렬합니다
 */
function nearestSafe(from: City, safe: readonly City[]): City[] {
  const others = safe.filter((c) => c.id !== from.id)
  const sameRegion = others.filter((c) => c.region === from.region)
  return [...(sameRegion.length ? sameRegion : others)]
    .sort((a, b) => distanceKm(from, a) - distanceKm(from, b))
    .slice(0, 2)
}

/** 인구를 나눌 몫: 갈 곳이 두 곳이면 가까운 쪽 60%, 먼 쪽 40% */
function split(to: City[]): number[] {
  return to.length === 2 ? [0.6, 0.4] : [1]
}

/**
 * 인구 이동 흐름 전체(단순 추정).
 * 안전한 도시 = 잠기지 않고, 위험하지도 않으며, 지금 재해 피해도 없는 곳
 */
export function migrationFlows(
  world: MigrationWorld,
  nowMs: number,
): MigrationFlow[] {
  const states = cityStates(world)
  const hit = disasterHitCities(world, nowMs)
  const safe = CITIES.filter((c) => states[c.id] === 'safe' && !hit.has(c.id))
  // 안전한 도시가 하나도 없으면 갈 곳이 없으므로 흐름도 없음
  if (safe.length === 0) return []
  const flows: MigrationFlow[] = []
  // 한 도시의 인구를 가까운 안전한 도시들로 나눠 보내는 안쪽 함수
  const send = (from: City, millions: number, kind: FlowKind) => {
    const to = nearestSafe(from, safe)
    split(to).forEach((share, i) =>
      flows.push({
        from: from.id,
        to: to[i].id,
        millions: millions * share,
        kind,
      }),
    )
  }
  for (const city of CITIES) {
    if (states[city.id] === 'flooded')
      send(city, displacedFromFlooding(city, world.seaLevel), 'sea')
    else if (hit.has(city.id))
      send(city, city.population * EVACUATION_SHARE, 'disaster')
  }
  return flows
}
