// 지어진 구조물의 모양과, 구조물이 가동 중인지·효과가 얼마나 났는지 묻는 함수입니다.

import type { StructureKind } from './catalog'

/** 지어진(또는 짓는 중인) 구조물 하나. 완공 연도(completeYear) 전에는 효과가 없습니다 */
export interface BuiltStructure {
  id: string
  kind: StructureKind
  /** 설치 지점 id (궤도 구조물은 'orbit', 전 지구 정책은 'global') */
  siteId: string
  startYear: number
  completeYear: number
}

/**
 * 완공 뒤 효과가 얼마나 나타났는지(0~1).
 * 방조제처럼 완공 즉시 효과가 나는 것은 바로 1이고, 감축 정책처럼 서서히 효과가 나는 것은 rampYears에 걸쳐 0에서 1로 올라갑니다
 */
export function effectFactor(
  structure: BuiltStructure,
  year: number,
  rampYears = 0,
): number {
  if (year < structure.completeYear) return 0
  if (rampYears <= 0) return 1
  return Math.min(1, (year - structure.completeYear) / rampYears)
}

/** 완공되어 가동 중인지 */
export function isActive(structure: BuiltStructure, year: number): boolean {
  return year >= structure.completeYear
}
