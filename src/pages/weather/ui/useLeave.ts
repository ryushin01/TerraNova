// 지구를 떠나 Original Universe의 우주 지도로 가고, 거기서 돌아올 때의 도착 장면.
// 두 사이트는 같은 주소(ryushin01.github.io) 아래 있어 서로 열리는지 먼저 물어볼 수 있습니다.

import { useCallback, useEffect, useState } from 'react'
import { http } from '@/shared/api'
import { COSMOS, COSMOS_PATH } from '@/shared/config'
import { handOver, uncoverFirst } from './warp/frame'

/** 덮개가 화면을 다 가리는 시각과, 도착해 걷히는 데 걸리는 시간(ms) */
const COVER = 1040
const LIFT = 1250
/** 지구가 그려져도 이만큼은 달린 뒤 걷고, 끝내 그려지지 않아도 이때는 걷음 */
const LEAST = 300
const MOST = 6000

/** leave: 덮고 떠남, hold: 덮인 채 지구가 그려지기를 기다림, arrive: 걷힘 */
export type Trip = 'leave' | 'hold' | 'arrive'

/** ready: 지구(또는 3D를 못 쓴다는 안내)가 그려져 보여 줄 만한지 */
export function useLeave(onStay: () => void, ready: boolean) {
  const [phase, setPhase] = useState<Trip>()
  /** more: 우주 지도에 함께 넘길 값(예: 바로 시작할 미션) */
  const leave = useCallback(
    async (more = '') => {
      const open = await http
        .head(COSMOS, { timeout: 4000 })
        .then((response) => response.ok)
        .catch(() => false)
      // 우주 지도가 열리지 않으면 이 자리에 머묾
      if (!open) return onStay()
      setPhase('leave')
      setTimeout(() => {
        handOver()
        window.location.assign(COSMOS_PATH + more)
      }, COVER)
    },
    [onStay],
  )

  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get('from') !== 'cosmos') return
    // 새로 고쳐도 도착 장면이 되풀이되지 않게 주소를 정리
    url.searchParams.delete('from')
    window.history.replaceState(null, '', url)
    setTimeout(() => setPhase('hold'))
  }, [])
  useEffect(() => {
    if (phase !== 'hold') return
    // 빛줄기가 그려지기 시작한 뒤에 첫 화면의 덮개를 치워야 사이가 비지 않음
    const swap = setTimeout(uncoverFirst, 80)
    const lift = setTimeout(() => setPhase('arrive'), ready ? LEAST : MOST)
    return () => {
      clearTimeout(swap)
      clearTimeout(lift)
    }
  }, [phase, ready])
  useEffect(() => {
    if (phase !== 'arrive') return
    uncoverFirst()
    const end = setTimeout(() => setPhase(undefined), LIFT)
    return () => clearTimeout(end)
  }, [phase])
  // 뒤로 가기로 돌아오면(브라우저가 그대로 살려 둔 화면) 덮개를 걷음
  useEffect(() => {
    const back = (event: PageTransitionEvent) => {
      if (event.persisted) setPhase(undefined)
    }
    window.addEventListener('pageshow', back)
    return () => window.removeEventListener('pageshow', back)
  }, [])
  return { phase, leave }
}
