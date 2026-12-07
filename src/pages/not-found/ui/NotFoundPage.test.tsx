// NotFoundPage.tsx의 테스트입니다. 검사하는 주제: NotFoundPage.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.

import { render, screen } from '@testing-library/react'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { useLocale } from '@/shared/i18n'
import { NotFoundPage } from './NotFoundPage'

function renderAt(path: string) {
  const root = createRootRoute({ component: Outlet })
  const index = createRoute({
    getParentRoute: () => root,
    path: '/',
    component: () => <p>시뮬레이터</p>,
  })
  const router = createRouter({
    routeTree: root.addChildren([index]),
    history: createMemoryHistory({ initialEntries: [path] }),
    defaultNotFoundComponent: NotFoundPage,
  })
  return render(<RouterProvider router={router} />)
}

describe('NotFoundPage', () => {
  afterEach(() => useLocale.setState({ locale: 'ko' }))

  it('없는 주소면 제목과 처음 화면 링크를 보여 주고 문서 제목을 바꾼다', async () => {
    renderAt('/no-such-page')
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: '페이지를 찾을 수 없습니다',
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '처음 화면으로' })).toHaveAttribute(
      'href',
      '/',
    )
    expect(document.title).toBe('페이지를 찾을 수 없습니다 · TerraNova')
  })

  it('영어로 바꿔 두었으면 영어로 보여 준다', async () => {
    useLocale.setState({ locale: 'en' })
    renderAt('/missing')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to start' })).toBeVisible()
  })
})
