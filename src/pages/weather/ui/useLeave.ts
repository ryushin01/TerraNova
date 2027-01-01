// 지구를 떠나 Original Universe의 우주 지도로 가고, 거기서 돌아올 때의 도착 장면.
// 두 사이트는 같은 주소(ryushin01.github.io) 아래 있어 서로 열리는지 먼저 물어볼 수 있습니다.

import { useCallback, useEffect, useState } from 'react'
import { http } from '@/shared/api'

export const COSMOS = '/Original_Universe/cosmos/'
/** 덮개가 화면을 다 가리는 시각과, 도착해 걷히는 데 걸리는 시간(ms) */
const COVER = 1040
const LIFT = 1250

export function useLeave(onStay: () => void) {
  const [phase, setPhase] = useState<'leave' | 'arrive'>()
  const leave = useCallback(async () => {
    const open = await http
      .head(COSMOS, { timeout: 4000 })
      .then((response) => response.ok)
      .catch(() => false)
    // 우주 지도가 열리지 않으면 이 자리에 머묾
    if (!open) return onStay()
    setPhase('leave')
    setTimeout(() => window.location.assign(`${COSMOS}?from=earth`), COVER)
  }, [onStay])

  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get('from') !== 'cosmos') return
    // 새로 고쳐도 도착 장면이 되풀이되지 않게 주소를 정리
    url.searchParams.delete('from')
    window.history.replaceState(null, '', url)
    const start = setTimeout(() => setPhase('arrive'))
    const end = setTimeout(() => setPhase(undefined), LIFT)
    return () => {
      clearTimeout(start)
      clearTimeout(end)
    }
  }, [])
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
