import {
  useCallback,
  useEffect,
  useEffectEvent,
  useSyncExternalStore,
} from 'react'

/**
 * CSS 미디어 쿼리(예: '(prefers-reduced-motion: reduce)')가 지금 맞는지 알려 주는 훅.
 *
 * 왜 useState + useEffect가 아니라 useSyncExternalStore인가?
 * - 미디어 쿼리 결과는 React 밖(브라우저)에 있는 값입니다. 이런 "바깥 저장소"를 읽는 공식 방법이 useSyncExternalStore입니다.
 * - 사전 렌더링(서버)에서는 window가 없으므로 세 번째 인자(서버 스냅숏)로 정한 값을 씁니다.
 *   하이드레이션 때도 같은 값을 써서 서버 HTML과 어긋나지 않고, 끝난 뒤 실제 값으로 바뀝니다.
 */
export function useMediaQuery(query: string, serverValue = false): boolean {
  // useCallback: query가 같으면 같은 함수를 돌려줌.
  // 구독 함수가 렌더링마다 새로 만들어지면 React가 매번 구독을 풀었다 다시 걸기 때문입니다.
  const subscribe = useCallback(
    (onChange: () => void) => {
      // matchMedia가 돌려주는 객체는 조건이 맞는지(matches)와 바뀔 때 알려 주는 change 이벤트를 가집니다
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      // 돌려준 함수는 구독을 풀 때(컴포넌트가 사라지거나 query가 바뀔 때) React가 부릅니다
      return () => list.removeEventListener('change', onChange)
    },
    [query],
  )
  return useSyncExternalStore(
    subscribe,
    // 브라우저에서 지금 값을 읽는 함수
    () => window.matchMedia(query).matches,
    // 서버(사전 렌더링)와 하이드레이션에서 쓸 값
    () => serverValue,
  )
}

/** 운영 체제의 '동작 줄이기' 설정을 켰는지 (켰으면 자동 회전·움직임을 줄임) */
export function usePrefersReducedMotion(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)')
}

/**
 * 브라우저 탭 제목(document.title)을 맞추는 훅.
 * 제목은 React가 그리는 화면 밖(문서)에 있으므로 이펙트에서 씁니다.
 * 언어를 바꾸면 title 값이 달라지고, 의존성 배열([title]) 덕분에 그때만 다시 실행됩니다.
 */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title
  }, [title])
}

/**
 * 일정 간격(ms)마다 callback을 부르는 훅. 컴포넌트가 사라지면 저절로 멈춥니다.
 *
 * useEffectEvent(React 19.2+)를 쓰는 까닭:
 * - callback은 보통 렌더링마다 새로 만들어지는 화살표 함수입니다.
 *   이것을 이펙트의 의존성에 넣으면 렌더링할 때마다 타이머를 지우고 다시 걸게 됩니다(간격이 흐트러짐).
 * - useEffectEvent로 감싼 함수는 의존성에 넣지 않아도 되고, 불릴 때마다 "가장 최근 렌더링의 callback"을 실행합니다.
 *   예전에는 ref에 최신 함수를 베껴 두는 방법(latest ref 패턴)으로 같은 일을 했습니다.
 */
export function useInterval(callback: () => void, ms: number): void {
  const onTick = useEffectEvent(callback)
  useEffect(() => {
    const id = window.setInterval(() => onTick(), ms)
    // 정리 함수: 컴포넌트가 사라지거나 ms가 바뀌면 타이머를 지움
    return () => window.clearInterval(id)
  }, [ms])
}

/** 구독할 것이 없는 값에 쓰는 빈 구독 함수 (useSyncExternalStore는 구독 함수를 꼭 받음) */
const subscribeNothing = () => () => {}

/**
 * 하이드레이션이 끝났는지. 서버가 만든 HTML에 React를 붙이는 동안(하이드레이션)은 false, 그 뒤와 화면 이동으로 새로 그릴 때는 true.
 * useSyncExternalStore는 하이드레이션 때 세 번째 인자(서버 스냅숏)를 쓰고, 끝나면 두 번째 인자(브라우저 값)로 다시 그려 줍니다.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  )
}
