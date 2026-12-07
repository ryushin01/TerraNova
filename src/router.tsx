// 라우터(주소 → 화면 연결)를 만드는 파일입니다. src/routes 폴더의 파일들이 routeTree.gen.ts(자동 생성)로 모이고, 그것을 여기서 씁니다.

import { createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'
import { AppErrorPage } from '@/app'
import { NotFoundPage } from '@/pages/not-found'

/** 라우터를 만듭니다. 함수로 둔 까닭: 사전 렌더링에서는 요청마다 새 라우터가 필요합니다. */
export function getRouter() {
  return createRouter({
    routeTree,
    // 뒤로 가기 했을 때 이전 스크롤 위치로 되돌림
    scrollRestoration: true,
    // 링크에 마우스를 올리거나 초점을 주면(intent) 그 화면의 코드를 미리 받아 둠
    defaultPreload: 'intent',
    // 없는 주소일 때와, 화면을 그리다 예외가 났을 때 보여 줄 화면
    defaultNotFoundComponent: NotFoundPage,
    defaultErrorComponent: AppErrorPage,
  })
}

// 타입스크립트에 "이 앱의 라우터는 이런 모양"이라고 알려 주는 선언. 이것이 있어야 <Link to="…">에 없는 주소를 쓰면 타입 오류가 납니다
declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
