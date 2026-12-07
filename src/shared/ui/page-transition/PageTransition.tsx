import { ViewTransition, useState } from 'react'
import type { ReactNode } from 'react'
import { useHydrated } from '@/shared/lib'

/**
 * 화면(페이지) 하나를 감싸, 다른 화면에서 이동해 올 때 두 화면이 부드럽게 겹쳐 바뀌게 합니다.
 *
 * <ViewTransition>(React 19.2+)은 브라우저의 View Transitions API를 React 방식으로 쓰게 해 줍니다.
 * 라우터가 화면 이동을 startTransition으로 감싸므로, 이동해서 이 컴포넌트가 새로 나타나면(enter) 전환이 돕니다.
 * - default="none": 화면 "안"에서 일어나는 변화(3D 불러오기, 탭 바꾸기 등)는 움직이지 않음
 *
 * 첫 방문(서버가 만든 HTML에 React를 붙이는 하이드레이션)에는 <ViewTransition>을 아예 넣지 않습니다.
 * 서버 HTML 안에 <ViewTransition>이 있으면 React가 HTML을 보여 주는 순간에도 전환을 돌리는데,
 * 전환이 도는 동안에는 화면이 클릭을 받지 않아 첫 화면에서 입력이 잠깐 먹지 않습니다(E2E가 잡아낸 문제).
 * 동작 줄이기를 켠 사용자는 app/styles/index.css에서 전환 애니메이션을 끕니다.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const hydrated = useHydrated()
  // useState의 초깃값은 처음 그릴 때 한 번만 쓰입니다. 그래서 "처음 그릴 때 하이드레이션 중이었는지"가 이 화면이 사라질 때까지 고정됩니다.
  // 도중에 감싸는 요소가 생기면 React가 화면 전체를 새로 만들기(상태가 모두 초기화) 때문에 값을 고정해 둡니다
  const [animate] = useState(hydrated)
  if (!animate) return children
  return (
    <ViewTransition enter="auto" exit="auto" default="none">
      {children}
    </ViewTransition>
  )
}
