// 시뮬레이션의 시계를 돌리는 훅입니다. 페이지에서 한 번만 부릅니다.

import { useEffect } from 'react'
import { useWorld } from './world/store'

/**
 * 브라우저가 화면을 그릴 때마다(초당 약 60번) 세계 저장소의 tick을 불러 시간을 진행합니다.
 * requestAnimationFrame을 쓰는 까닭: 화면 갱신에 맞춰 불리고, 탭이 가려지면 브라우저가 저절로 멈춰 줍니다(setInterval은 계속 돎)
 */
export function useSimulationClock() {
  useEffect(() => {
    // frame: 예약 번호(취소할 때 씀), last: 지난번에 불린 시각
    let frame = 0
    let last = performance.now()
    // now는 브라우저가 넘겨주는 지금 시각(ms). 지난번과의 차이를 초로 바꿔 넘깁니다
    const loop = (now: number) => {
      useWorld.getState().tick((now - last) / 1000)
      last = now
      // 다음 화면 갱신 때 다시 불리도록 스스로를 예약(이렇게 이어 가는 것이 애니메이션 루프)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    // 정리 함수: 페이지를 떠나면 예약을 취소해 루프를 멈춤
    return () => cancelAnimationFrame(frame)
  }, [])
}
