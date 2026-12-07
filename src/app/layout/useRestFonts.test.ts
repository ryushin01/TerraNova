// useRestFonts.ts의 테스트입니다. 검사하는 주제: useRestFonts.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 가짜 타이머(vi.useFakeTimers): setTimeout·setInterval의 시간을 테스트가 직접 넘깁니다(vi.advanceTimersByTime). 5초를 실제로 기다리지 않고도 "5초 뒤"를 검사할 수 있습니다. 끝나면 진짜 타이머로 되돌립니다.
// 훅 검사(renderHook): 훅은 컴포넌트 안에서만 부를 수 있으므로, 훅만 부르는 작은 컴포넌트를 대신 만들어 결과를 돌려주는 도우미를 씁니다.

import { renderHook } from '@testing-library/react'
import { useRestFonts } from './useRestFonts'

const restLink = () =>
  document.head.querySelector<HTMLLinkElement>('link[href="/rest.css"]')

describe('useRestFonts', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('페이지를 다 받고 1초 뒤에 나머지 글꼴 CSS를 낮은 우선순위로 붙이고, 받으면 적용한다', () => {
    const { unmount } = renderHook(() => useRestFonts('/rest.css'))
    expect(restLink()).toBeNull()

    vi.advanceTimersByTime(1000)
    // jsdom에는 requestIdleCallback이 없어 바로 붙임
    const link = restLink()
    expect(link?.rel).toBe('stylesheet')
    expect(link?.media).toBe('print')

    link?.dispatchEvent(new Event('load'))
    expect(link?.media).toBe('all')

    unmount()
    expect(restLink()).toBeNull()
  })

  it('붙이기 전에 사라지면 아무것도 붙이지 않는다', () => {
    const { unmount } = renderHook(() => useRestFonts('/rest.css'))
    unmount()
    vi.advanceTimersByTime(5000)
    expect(restLink()).toBeNull()
  })
})
