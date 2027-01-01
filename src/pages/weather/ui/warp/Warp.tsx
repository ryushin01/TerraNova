// 광속 이동 덮개: 지구를 떠나 우주 지도로 가거나, 우주에서 지구로 돌아올 때.

import { useEffect, useRef } from 'react'
import { usePrefersReducedMotion } from '@/shared/lib'
import { startField } from './field'
import css from './warp.module.css'

/** leave: 덮은 채로 떠남, arrive: 덮인 채로 시작해 걷힘 */
export function Warp({
  phase,
  label,
}: {
  phase: 'leave' | 'arrive'
  label: string
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const still = usePrefersReducedMotion()
  useEffect(() => {
    if (!canvas.current || still) return
    const field = startField(canvas.current)
    if (phase === 'arrive') field.brake()
    return () => field.stop()
  }, [phase, still])
  return (
    <div className={css.portal} data-phase={phase} data-ui>
      {!still && <canvas ref={canvas} aria-hidden="true" />}
      <p role="status">{label}</p>
    </div>
  )
}
