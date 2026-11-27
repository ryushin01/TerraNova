/**
 * 저장·공유 시나리오 검사 (ArkType). 첫 화면 묶음에 넣지 않도록 loadSnapshotSchema()로 따로 받습니다
 */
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

/** 자기 키만 인정 (`'toString' in SCENARIOS`처럼 원형 사슬의 이름은 거부) */
const ownKey = <TKey extends string>(record: Record<TKey, unknown>) =>
  type('string').narrow((key): key is TKey => Object.hasOwn(record, key))

const structureKind = ownKey<StructureKind>(STRUCTURES)

/** [종류, 지점, 착공 연도, 완공 연도]. 지점은 그 구조물을 세울 수 있는 곳이어야 함 */
const structureEntry = type([
  structureKind,
  'string',
  '1900 <= number <= 3000',
  '1900 <= number <= 3100',
]).narrow(([kind, siteId]) => {
  const target = STRUCTURES[kind].target
  return target === 'orbit' || target === 'global'
    ? siteId === target
    : getSite(siteId)?.kind === target
})

/** 저장·공유 시나리오의 모양과 범위 (주소·저장소에서 들어온 값 검사용) */
export const snapshotSchema = type({
  v: '1',
  scenario: ownKey<ScenarioId>(SCENARIOS),
  speed: ownKey<SpeedId>(SPEED_BY_ID),
  year: '1900 <= number <= 3000',
  seaLevel: '-10 <= number <= 100',
  budget: '-1000000 <= number <= 10000000',
  heldHour: '0 <= number <= 24',
  selectedSiteId: type('string')
    .narrow((id) => getSite(id) !== undefined)
    .or('null'),
  structures: structureEntry.array().atMostLength(200),
})

/** 밖에서 들어온 값(주소·저장소)을 검사합니다. 잘못되면 null */
export function parseSnapshot(value: unknown): Snapshot | null {
  const snapshot = snapshotSchema(value)
  return snapshot instanceof type.errors ? null : snapshot
}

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

/** 저장 목록 한 항목. 시나리오는 공유 링크와 같은 검사를 거침 */
const savedScenario = type({
  id: 'string',
  name: 'string',
  savedAt: 'string',
  snapshot: snapshotSchema,
})

/** 저장소 값(JSON 글자)에서 모양이 맞는 항목만 꺼냅니다. JSON이 아니거나 배열이 아니면 빈 목록 */
export function parseSavedScenarios(raw: string): SavedScenario[] {
  try {
    const list: unknown = JSON.parse(raw)
    if (!Array.isArray(list)) return []
    return list.flatMap((value: unknown) => {
      const item = savedScenario(value)
      if (item instanceof type.errors) return []
      const { id, name, savedAt, snapshot } = item
      return [{ id, name, savedAt, snapshot }]
    })
  } catch {
    return []
  }
}
