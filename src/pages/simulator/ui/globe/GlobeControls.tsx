// 지구본을 끌어서 돌리고 휠로 확대하는 조작기입니다(three.js의 OrbitControls를 감쌈).

import {
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react'
import type { Ref } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

/** 손을 뗀 뒤 관성으로 미끄러지다 거의 멈출 때까지의 시간(ms). 감속 계수 0.08이면 약 1초라 여유 있게 1.5초로 잡았습니다 */
export const CONTROLS_SETTLE_MS = 1_500

/** 조작기 설정값과 콜백 */
export interface GlobeControlsProps {
  autoRotate: boolean
  autoRotateSpeed: number
  enableDamping: boolean
  dampingFactor: number
  rotateSpeed: number
  zoomSpeed: number
  minDistance: number
  maxDistance: number
  /** 사용자가 끌기·확대를 시작하면 */
  onStart?: () => void
  // 바깥에서 조작기를 다룰 손잡이. React 19부터 ref는 다른 prop과 똑같이 받습니다(예전의 forwardRef로 감쌀 필요가 없음)
  ref?: Ref<GlobeControlsHandle>
}

/** 바깥에 내어 주는 손잡이의 모양 */
export interface GlobeControlsHandle {
  instance: OrbitControls
  update: () => void
  /** 사용자가 끌거나 확대하는 중이거나, 손을 뗀 뒤 감속하는 중 */
  isActive: () => boolean
}

/**
 * 지구본 궤도 조작기.
 *
 * drei 라이브러리의 <OrbitControls>를 쓰지 않고 three.js 조작기를 직접 감싼 까닭(성능):
 * drei 것은 카메라가 바뀔 때마다 다음 프레임을 요청합니다. 그러면 느린 자동 회전만 있을 때도 매 화면 갱신마다 그리게 됩니다.
 * 여기서는 "사용자가 조작하는 동안"에만 바뀔 때마다 그리고, 자동 회전은 지난 시간에 비례해 돌립니다(화면 주사율과 무관하게 같은 빠르기).
 */
export function GlobeControls({
  onStart,
  ref,
  ...options
}: GlobeControlsProps) {
  // R3F의 useThree: 캔버스 안의 공용 객체(카메라, 렌더러, 이벤트 대상, 다시 그리기 요청 함수)를 꺼냅니다. 선택자를 주면 그 값이 바뀔 때만 다시 그립니다
  const camera = useThree((state) => state.camera)
  const gl = useThree((state) => state.gl)
  const target = useThree((state) => state.events.connected) as
    HTMLElement | undefined
  const invalidate = useThree((state) => state.invalidate)
  // 조작기 객체는 카메라가 바뀔 때만 새로 만듭니다(useMemo). 매번 만들면 끌던 상태가 사라집니다
  const controls = useMemo(() => new OrbitControls(camera), [camera])
  // 끌고 있는지와, 손을 뗀 뒤 미끄러짐이 끝나는 시각. 화면에 영향이 없는 값이라 상태가 아닌 ref에 둡니다
  const activity = useRef({ dragging: false, settleUntil: 0 })
  // useEffectEvent: 조작기 이벤트(아래 이펙트 안)에서 부를 함수. 부를 때마다 가장 최근의 onStart를 실행하므로,
  // onStart를 이펙트의 의존성에 넣지 않아도 됩니다(넣으면 부모가 다시 그릴 때마다 리스너를 뗐다 붙이게 됨).
  // 예전에는 ref에 최신 함수를 베껴 두는 방법을 썼습니다
  const notifyStart = useEffectEvent(() => onStart?.())

  // 설정값을 조작기에 그대로 옮김(Object.assign). 의존성 배열이 없어 그릴 때마다 실행되지만 값 몇 개를 대입할 뿐이라 가볍습니다.
  // useLayoutEffect를 쓴 까닭: 화면을 그리기 "전에" 반영되어야 첫 프레임부터 새 설정이 적용됩니다. 지구 중심이 화면 밖으로 밀리지 않게 평행 이동(pan)은 끕니다
  useLayoutEffect(() => {
    Object.assign(controls, options, { enablePan: false })
  })

  // 조작기를 캔버스 요소에 연결(포인터·휠 이벤트를 듣기 시작)하고, 정리할 때 끊습니다
  useEffect(() => {
    const element = target ?? gl.domElement
    // DOM 이벤트를 받을 수 없는 캔버스(테스트용 렌더러, OffscreenCanvas)면 연결하지 않습니다.
    // 키보드 연결 기능은 쓰지 않으므로, 연결을 끊는 것이 곧 조작기 정리입니다
    if (typeof element.addEventListener !== 'function') return
    controls.connect(element)
    return () => controls.disconnect()
  }, [controls, target, gl])

  // 조작기의 이벤트를 듣습니다: start(끌기·확대 시작), end(손을 뗌), change(카메라가 움직임)
  useEffect(() => {
    const isActive = () =>
      activity.current.dragging ||
      performance.now() < activity.current.settleUntil
    const start = () => {
      activity.current.dragging = true
      notifyStart()
      invalidate()
    }
    const end = () => {
      activity.current.dragging = false
      activity.current.settleUntil = performance.now() + CONTROLS_SETTLE_MS
      invalidate()
    }
    // 자동 회전이나 코드로 옮긴 변화는 이미 그리고 있는 프레임에 들어갑니다. 그래서 사용자 조작 중일 때만 다시 그리기를 요청합니다
    const change = () => {
      if (isActive()) invalidate()
    }
    controls.addEventListener('start', start)
    controls.addEventListener('end', end)
    controls.addEventListener('change', change)
    return () => {
      controls.removeEventListener('start', start)
      controls.removeEventListener('end', end)
      controls.removeEventListener('change', change)
    }
  }, [controls, invalidate])

  // useImperativeHandle: 부모가 준 ref에 "우리가 고른 것만" 내어 줍니다(조작기 객체, 갱신 함수, 조작 중인지)
  useImperativeHandle(
    ref,
    () => ({
      instance: controls,
      update: () => {
        controls.update()
      },
      isActive: () =>
        activity.current.dragging ||
        performance.now() < activity.current.settleUntil,
    }),
    [controls],
  )

  // 매 프레임 조작기를 갱신(관성·자동 회전). useFrame은 R3F의 훅으로 프레임을 그릴 때마다 불립니다.
  // delta(지난 프레임 뒤 흐른 초)를 0.1초로 제한: 쉬다가 다시 그릴 때 지난 시간이 길어도 한 번에 크게 돌지 않게 합니다
  useFrame((_, delta) => {
    controls.update(Math.min(delta, 0.1))
  })

  // 화면에 그릴 것은 없음(동작만 하는 컴포넌트)
  return null
}
