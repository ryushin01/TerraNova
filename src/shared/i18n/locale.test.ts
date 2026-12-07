// locale.ts의 테스트입니다. 검사하는 주제: 화면 언어 저장.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 훅 검사(renderHook): 훅은 컴포넌트 안에서만 부를 수 있으므로, 훅만 부르는 작은 컴포넌트를 대신 만들어 결과를 돌려주는 도우미를 씁니다.
// 브라우저 저장소: jsdom이 제공하는 localStorage를 쓰고, 테스트끼리 영향을 주지 않게 시작할 때 비웁니다.
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.

import { renderHook } from '@testing-library/react'
import { useLocale, useLocaleSync } from './locale'

describe('화면 언어 저장', () => {
  beforeEach(() => {
    window.localStorage.clear()
    useLocale.setState({ locale: 'ko' })
  })

  it('옛 이름(earth-plan)으로 저장한 언어를 불러와 새 키로 옮긴다', () => {
    window.localStorage.setItem('earth-plan:locale', 'en')
    renderHook(() => useLocaleSync())
    expect(useLocale.getState().locale).toBe('en')
    expect(window.localStorage.getItem('terranova:locale')).toBe('en')
    expect(window.localStorage.getItem('earth-plan:locale')).toBeNull()
  })

  it('언어를 바꾸면 새 키에 저장한다', () => {
    useLocale.getState().setLocale('en')
    expect(window.localStorage.getItem('terranova:locale')).toBe('en')
  })

  it('새 키로 옮기지 못하면 언어를 옛 키에 계속 저장한다', () => {
    window.localStorage.setItem('earth-plan:locale', 'en')
    const original = Storage.prototype.setItem
    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(function (this: Storage, key, value) {
        if (key === 'terranova:locale')
          throw new DOMException('저장 공간 부족', 'QuotaExceededError')
        original.call(this, key, value)
      })
    renderHook(() => useLocaleSync())
    expect(useLocale.getState().locale).toBe('en')
    useLocale.getState().setLocale('ko')
    expect(window.localStorage.getItem('earth-plan:locale')).toBe('ko')
    setItem.mockRestore()
  })
})
