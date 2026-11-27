import type { StructureKind } from '../structure/catalog'
import type { BuiltStructure } from '../structure/types'
import type { ScenarioId } from './scenario'
import type { SpeedId } from './time'
import type { WorldState } from './types'

/** 저장·공유하는 시나리오 (재해 애니메이션은 빼고 지속되는 상태만) */
export interface Snapshot {
  v: 1
  scenario: ScenarioId
  year: number
  seaLevel: number
  budget: number
  speed: SpeedId
  heldHour: number
  selectedSiteId: string | null
  /** [종류, 지점, 착공 연도, 완공 연도] */
  structures: Array<[StructureKind, string, number, number]>
}

const round = (n: number, digits = 4) =>
  Math.round(n * 10 ** digits) / 10 ** digits

export function toSnapshot(state: WorldState): Snapshot {
  return {
    v: 1,
    scenario: state.scenario,
    year: round(state.year, 6),
    seaLevel: round(state.seaLevel),
    budget: round(state.budget, 1),
    speed: state.speed,
    heldHour: round(state.heldHour, 2),
    selectedSiteId: state.selectedSiteId,
    structures: state.structures.map((s) => [
      s.kind,
      s.siteId,
      round(s.startYear, 6),
      round(s.completeYear, 6),
    ]),
  }
}

export function snapshotStructures(snapshot: Snapshot): BuiltStructure[] {
  return snapshot.structures.map(
    ([kind, siteId, startYear, completeYear], i) => ({
      id: `${kind}-${siteId}-s${i}`,
      kind,
      siteId,
      startYear,
      completeYear,
    }),
  )
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function fromBase64Url(code: string): string {
  const base64 = code.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  return new TextDecoder().decode(
    Uint8Array.from(binary, (c) => c.charCodeAt(0)),
  )
}

export function encodeSnapshot(snapshot: Snapshot): string {
  return toBase64Url(JSON.stringify(snapshot))
}

/** 공유 주소의 검색 매개변수 이름 */
export const SHARE_PARAM = 's'

/**
 * 시나리오 검사(ArkType)를 담은 모듈. 첫 화면 묶음을 가볍게 하려고 공유 링크·저장 목록을 읽을 때 따로 받습니다
 * (서비스 워커가 미리 받으므로 오프라인에서도 됨)
 */
export const loadSnapshotSchema = () => import('./snapshotSchema')
