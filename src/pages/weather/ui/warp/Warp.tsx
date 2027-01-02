// 광속 이동 덮개: 지구를 떠나 우주 지도로 가거나, 우주에서 지구로 돌아올 때.

import { useEffect, useRef } from 'react'
import { usePrefersReducedMotion } from '@/shared/lib'
import { startField } from './field'
import type { Trip } from '../useLeave'
import css from './warp.module.css'

/** 덮인 채 시작할 때 빛줄기가 이미 달린 시간(초). 떠난 화면이 멈춘 자리와 이어짐 */
const RUNNING = 1.04

export function Warp({ phase, label }: { phase: Trip; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const still = usePrefersReducedMotion()
  const field = useRef<ReturnType<typeof startField>>(undefined)
  const covered = phase !== 'leave'
  useEffect(() => {
    if (!canvas.current || still) return
    const now = startField(canvas.current, covered ? RUNNING : 0)
    field.current = now
    return () => now.stop()
  }, [covered, still])
  // 기다리던 빛줄기를 그대로 둔 채 속도만 줄임
  useEffect(() => {
    if (phase === 'arrive') field.current?.brake()
  }, [phase])
  return (
    <div className={css.portal} data-phase={phase} data-ui>
      {!still && <canvas ref={canvas} data-warp aria-hidden="true" />}
      <p role="status">{label}</p>
    </div>
  )
}
