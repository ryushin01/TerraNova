// 바깥에서 들어온 시나리오(공유 링크 ?s=…, 브라우저에 저장한 목록)를 검사하는 파일입니다.
//
// 왜 검사하는가: 주소와 저장소의 값은 누구나 고칠 수 있습니다. 믿고 그대로 상태에 넣으면
// 연도가 문자열이거나 구조물이 십만 개인 링크 하나로 화면이 깨지거나 멈출 수 있습니다.
// 그래서 "모양(타입)과 범위"를 실행 중에 확인하고, 하나라도 어긋나면 통째로 버립니다.
// ArkType: 타입스크립트 문법과 비슷한 글로 검사 규칙을 적는 라이브러리. 검사를 통과한 값은 타입도 저절로 좁혀집니다.
// 이 파일은 첫 화면 묶음에 넣지 않고 loadSnapshotSchema()로 따로 받습니다.

import { type } from 'arktype'
import { getSite } from '../site/data'
import { STRUCTURES } from '../structure/catalog'
import type { StructureKind } from '../structure/catalog'
import { SCENARIOS } from './scenario'
import type { ScenarioId } from './scenario'
import { fromBase64Url } from './snapshot'
import type { Snapshot } from './snapshot'
import { SPEED_BY_ID } from './time'
import type { SpeedId } from './time'

/**
 * "객체가 직접 가진 키"만 통과시키는 검사를 만듭니다.
 * `key in obj`를 쓰면 안 되는 까닭: 'toString'이나 'constructor'처럼 모든 객체가 물려받은 이름도 참이 됩니다.
 * 그러면 scenario: 'toString' 같은 값이 통과해 SCENARIOS['toString']을 읽게 됩니다. Object.hasOwn은 자기 키만 봅니다.
 * narrow의 `(key): key is TKey`는 타입 가드: 참을 돌려주면 그 값의 타입을 TKey로 좁혀 줍니다
 */
const ownKey = <TKey extends string>(record: Record<TKey, unknown>) =>
  type('string').narrow((key): key is TKey => Object.hasOwn(record, key))

// 구조물 종류 검사(카탈로그에 있는 종류만)
const structureKind = ownKey<StructureKind>(STRUCTURES)

// 구조물 한 개 [종류, 지점, 착공 연도, 완공 연도]의 검사.
// '1900 <= number <= 3000'처럼 범위를 글로 적을 수 있습니다
const structureEntry = type([
  structureKind,
  'string',
  '1900 <= number <= 3000',
  '1900 <= number <= 3100',
  // 모양이 맞은 뒤의 추가 검사: 그 구조물을 세울 수 있는 곳인가.
  // 궤도·지구 전체가 대상인 구조물은 지점이 'orbit'·'global'이어야 하고, 나머지는 지점의 종류(도시·화산 등)가 맞아야 합니다.
  // `?.`는 옵셔널 체이닝: getSite가 undefined를 돌려주면 오류 없이 undefined가 됩니다
]).narrow(([kind, siteId]) => {
  const target = STRUCTURES[kind].target
  return target === 'orbit' || target === 'global'
    ? siteId === target
    : getSite(siteId)?.kind === target
})

/** 스냅숏 전체의 모양과 범위 */
export const snapshotSchema = type({
  v: '1',
  scenario: ownKey<ScenarioId>(SCENARIOS),
  speed: ownKey<SpeedId>(SPEED_BY_ID),
  year: '1900 <= number <= 3000',
  seaLevel: '-10 <= number <= 100',
  budget: '-1000000 <= number <= 10000000',
  heldHour: '0 <= number <= 24',
  // 고른 지점은 실제로 있는 지점이거나 null
  selectedSiteId: type('string')
    .narrow((id) => getSite(id) !== undefined)
    .or('null'),
  // 구조물은 200개까지만(터무니없이 긴 링크로 브라우저를 멈추게 하는 것을 막음)
  structures: structureEntry.array().atMostLength(200),
})

/**
 * 바깥에서 들어온 값을 검사합니다. 통과하면 스냅숏, 아니면 null.
 * 매개변수 타입이 unknown인 까닭: "무엇이 들어올지 모른다"를 타입으로 표현한 것. any와 달리 검사 전에는 아무 것도 못 하게 막아 줍니다
 */
export function parseSnapshot(value: unknown): Snapshot | null {
  // ArkType의 검사 함수는 실패하면 type.errors 객체를 돌려줍니다(예외를 던지지 않음)
  const snapshot = snapshotSchema(value)
  return snapshot instanceof type.errors ? null : snapshot
}

/** 공유 링크의 글자 → 스냅숏. Base64가 깨졌거나 JSON이 아니면 예외가 나므로 try로 받아 null로 돌려줍니다 */
export function decodeSnapshot(code: string): Snapshot | null {
  try {
    return parseSnapshot(JSON.parse(fromBase64Url(code)))
  } catch {
    return null
  }
}

/** 이 브라우저에 저장한 시나리오 한 개 */
export interface SavedScenario {
  id: string
  name: string
  savedAt: string
  snapshot: Snapshot
}

// 저장 목록 한 항목의 검사. 안의 시나리오는 공유 링크와 같은 검사를 거칩니다
const savedScenario = type({
  id: 'string',
  name: 'string',
  savedAt: 'string',
  snapshot: snapshotSchema,
})

/**
 * 저장소의 글자(JSON)에서 모양이 맞는 항목만 꺼냅니다. JSON이 아니거나 배열이 아니면 빈 목록.
 * 항목 하나가 깨져도 나머지는 살립니다
 */
export function parseSavedScenarios(raw: string): SavedScenario[] {
  try {
    // `: unknown`을 붙여 JSON.parse의 결과(any)를 "아직 모르는 값"으로 다룹니다
    const list: unknown = JSON.parse(raw)
    if (!Array.isArray(list)) return []
    // flatMap: 항목마다 배열을 돌려주고 그것들을 이어 붙임. 빈 배열을 돌려주면 그 항목은 빠집니다(걸러 내기 + 바꾸기를 한 번에)
    return list.flatMap((value: unknown) => {
      const item = savedScenario(value)
      if (item instanceof type.errors) return []
      // 필요한 필드만 골라 새 객체로(검사에 없던 낯선 필드가 따라오지 않게)
      const { id, name, savedAt, snapshot } = item
      return [{ id, name, savedAt, snapshot }]
    })
  } catch {
    return []
  }
}
