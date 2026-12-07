// 시나리오를 저장하고 공유 링크로 만드는 코드입니다.
// 스냅숏 = 세계 상태 가운데 "다시 만들 수 있을 만큼만" 추린 작은 객체. 이것을 글자로 바꿔 주소 뒤에 붙이면(?s=…) 공유 링크가 됩니다.

import type { StructureKind } from '../structure/catalog'
import type { BuiltStructure } from '../structure/types'
import type { ScenarioId } from './scenario'
import type { SpeedId } from './time'
import type { WorldState } from './types'

/**
 * 저장·공유하는 시나리오. 재해 애니메이션과 사건 기록은 빼고 계속 남는 상태만 담습니다(링크를 짧게).
 * v는 형식 버전: 나중에 모양을 바꾸면 옛 링크를 구별할 수 있습니다
 */
export interface Snapshot {
  v: 1
  scenario: ScenarioId
  year: number
  seaLevel: number
  budget: number
  speed: SpeedId
  heldHour: number
  selectedSiteId: string | null
  // 구조물은 [종류, 지점, 착공 연도, 완공 연도] 배열로 저장. 객체보다 글자 수가 적어 링크가 짧아집니다
  structures: Array<[StructureKind, string, number, number]>
}

/** 소수점 아래 digits자리로 반올림. 0.1 + 0.2 = 0.30000000000000004 같은 긴 꼬리를 잘라 링크를 짧게 합니다 */
const round = (n: number, digits = 4) =>
  Math.round(n * 10 ** digits) / 10 ** digits

/** 세계 상태 → 스냅숏 */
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

/**
 * 스냅숏의 구조물 배열 → 상태에서 쓰는 구조물 객체. id는 종류·지점·순번으로 다시 만듭니다.
 * ([kind, siteId, …], i)는 배열 구조 분해: 배열의 칸을 순서대로 이름 붙여 꺼냅니다
 */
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

/**
 * 글자를 주소에 넣을 수 있는 Base64URL로 바꿉니다.
 * btoa는 영문 범위의 글자만 받으므로, 먼저 UTF-8 바이트로 바꾼 뒤(TextEncoder) 바이트마다 글자 하나로 옮깁니다.
 * 그리고 주소에서 특별한 뜻이 있는 +, /를 -, _로 바꾸고 끝의 =(채움 문자)를 뗍니다
 */
function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** toBase64Url의 반대. 떼어 낸 =를 길이가 4의 배수가 되게 다시 붙인 뒤 풉니다 */
export function fromBase64Url(code: string): string {
  const base64 = code.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  return new TextDecoder().decode(
    Uint8Array.from(binary, (c) => c.charCodeAt(0)),
  )
}

/** 스냅숏 → 공유 링크에 넣을 글자 */
export function encodeSnapshot(snapshot: Snapshot): string {
  return toBase64Url(JSON.stringify(snapshot))
}

/** 공유 주소의 검색 매개변수 이름(?s=…) */
export const SHARE_PARAM = 's'

/**
 * 스냅숏 검사 코드(ArkType 라이브러리 포함)를 필요할 때 따로 받는 함수.
 * import()는 "동적 가져오기": 이 줄이 실행될 때 비로소 그 파일을 내려받습니다.
 * 검사 라이브러리는 공유 링크를 열거나 저장 목록을 읽을 때만 필요하므로, 첫 화면 묶음에서 빼 처음 받는 양을 줄입니다.
 * 서비스 워커가 이 조각도 미리 받아 두므로 오프라인에서도 됩니다
 */
export const loadSnapshotSchema = () => import('./snapshotSchema')
