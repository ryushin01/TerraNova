// storage.ts의 테스트입니다. 검사하는 주제: readMigrated.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.
// 가짜 함수(vi.fn): 콜백 자리에 넣어 불린 횟수와 인자를 확인합니다.
// 브라우저 저장소: jsdom이 제공하는 localStorage를 쓰고, 테스트끼리 영향을 주지 않게 시작할 때 비웁니다.

import { readMigrated } from './storage'

describe('readMigrated', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('새 키에 값이 있으면 그 값과 새 키를 돌려준다', () => {
    window.localStorage.setItem('new', 'a')
    window.localStorage.setItem('old', 'b')
    expect(readMigrated(window.localStorage, 'new', 'old')).toEqual({
      value: 'a',
      key: 'new',
    })
  })

  it('옛 키에만 값이 있으면 새 키로 옮기고 옛 키를 지운다', () => {
    window.localStorage.setItem('old', 'b')
    expect(readMigrated(window.localStorage, 'new', 'old')).toEqual({
      value: 'b',
      key: 'new',
    })
    expect(window.localStorage.getItem('new')).toBe('b')
    expect(window.localStorage.getItem('old')).toBeNull()
  })

  it('두 키 모두 비어 있으면 값은 null, 쓸 곳은 새 키', () => {
    expect(readMigrated(window.localStorage, 'new', 'old')).toEqual({
      value: null,
      key: 'new',
    })
  })

  it('옮겨 쓰기가 막히면 옛 값을 지우지 않고, 옛 키를 계속 쓰라고 알린다', () => {
    const removeItem = vi.fn()
    const storage = {
      getItem: (key: string) => (key === 'old' ? 'b' : null),
      setItem: () => {
        throw new DOMException('저장 공간 부족', 'QuotaExceededError')
      },
      removeItem,
    } as unknown as Storage
    expect(readMigrated(storage, 'new', 'old')).toEqual({
      value: 'b',
      key: 'old',
    })
    expect(removeItem).not.toHaveBeenCalled()
  })
})
