// 화면 패널을 위한 "솎아 낸" 세계 상태입니다. 이 프로젝트의 중요한 성능 장치입니다.
//
// 문제: 재생 중에는 시간이 매 프레임(초당 60번) 흐르므로 세계 상태도 초당 60번 바뀝니다.
// 패널들이 원본(useWorld)을 구독하면 숫자 몇 개를 보여 주려고 초당 60번 다시 그립니다.
// 해결: 사본 저장소를 하나 더 두고, 재생 중의 변화는 0.1초에 한 번만 사본으로 옮깁니다.
// 패널은 사본(useWorldSampled)을 읽고, 3D 장면은 원본을 매 프레임 직접 읽습니다(useWorld.getState()).

import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { isTicking, useWorld } from './store'
import type { WorldStore } from './store'

/** 시간이 흘러 바뀐 값을 화면에 반영하는 최소 간격(100ms = 초당 10번). 사람 눈에 숫자는 이 정도면 충분히 부드럽습니다 */
export const SAMPLE_MS = 100

// 사본 저장소. zustand/vanilla의 createStore는 React 없이 쓰는 저장소를 만듭니다. 처음 값은 원본의 지금 값
const sampled = createStore<WorldStore>(() => useWorld.getState())

// 예약해 둔 타이머와, 마지막으로 옮긴 시각. 모듈 최상위 변수라 앱 전체에 하나만 있습니다
let timer: ReturnType<typeof setTimeout> | undefined
let last = Number.NEGATIVE_INFINITY

/** 원본의 지금 값을 사본으로 옮깁니다. setState의 두 번째 인자 true는 "합치지 말고 통째로 바꿈" */
function flush() {
  clearTimeout(timer)
  timer = undefined
  last = performance.now()
  sampled.setState(useWorld.getState(), true)
}

// 원본이 바뀔 때마다 불립니다(모듈을 처음 가져올 때 한 번 구독)
useWorld.subscribe(() => {
  // 시간 진행(tick)이 아닌 변화 = 사용자의 조작(건설, 슬라이더 등)은 기다리지 않고 바로 옮김(눌렀는데 0.1초 늦게 반응하면 답답하므로)
  if (!isTicking()) {
    flush()
    return
  }
  // 시간 진행으로 바뀐 것은 타이머로 모아서 옮김. 한 프레임 안에 진행·사건·미션이 잇따라 바뀌어도 한 번만 옮깁니다.
  // `??=`는 "비어 있을 때만 대입": 이미 예약돼 있으면 또 걸지 않습니다
  timer ??= setTimeout(
    flush,
    Math.max(0, SAMPLE_MS - (performance.now() - last)),
  )
})

/**
 * 솎아 낸 세계 상태에서 값을 골라 읽는 훅. 쓰는 법은 useWorld와 같습니다: useWorldSampled((s) => s.seaLevel).
 * 패널에서는 useWorld 대신 반드시 이것을 씁니다(AGENTS.md의 성능 규칙)
 */
export function useWorldSampled<T>(selector: (state: WorldStore) => T): T {
  return useStore(sampled, selector)
}
