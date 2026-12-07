// earlyWake.ts의 테스트입니다. 검사하는 주제: EARLY_WAKE_SCRIPT.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 감시(vi.spyOn): 있는 함수를 그대로 두거나 가짜로 바꾸면서 "불렸는지, 무엇으로 불렸는지"를 기록합니다.

import { EARLY_WAKE_SCRIPT, WAKE_EVENTS, wokeEarly } from './earlyWake'

describe('EARLY_WAKE_SCRIPT', () => {
  afterEach(() => {
    Reflect.deleteProperty(window, '__terraNovaWoke')
  })

  it('첫 입력을 기록하고 나머지 듣기는 그만둔다', () => {
    const add = vi.spyOn(window, 'addEventListener')
    const remove = vi.spyOn(window, 'removeEventListener')
    // 문서 머리에서 실행되는 것과 같게 스크립트 문자열을 실행
    new Function(EARLY_WAKE_SCRIPT)()
    expect(add.mock.calls.map(([type]) => type)).toEqual([...WAKE_EVENTS])
    expect(wokeEarly()).toBe(false)

    window.dispatchEvent(new Event('keydown'))
    expect(wokeEarly()).toBe(true)
    expect(remove.mock.calls.map(([type]) => type)).toEqual([...WAKE_EVENTS])
    vi.restoreAllMocks()
  })
})
