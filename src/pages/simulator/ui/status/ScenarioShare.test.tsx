// ScenarioShare.tsx의 테스트입니다. 검사하는 주제: ScenarioShare.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 사용자 입력 흉내(@testing-library/user-event): 클릭·타이핑·Tab 키를 실제 사용자처럼 차례로 일으킵니다. 이벤트 하나만 쏘는 fireEvent보다 실제 동작에 가깝습니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).
// 브라우저 저장소: jsdom이 제공하는 localStorage를 쓰고, 테스트끼리 영향을 주지 않게 시작할 때 비웁니다.
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SHARE_PARAM, toSnapshot } from '../../model/world/snapshot'
import { decodeSnapshot } from '../../model/world/snapshotSchema'
import { useWorld } from '../../model/world/store'
import { ScenarioShare, shareUrl } from './ScenarioShare'

describe('ScenarioShare', () => {
  beforeEach(() => {
    window.localStorage.clear()
    useWorld.getState().reset()
  })

  it('공유 주소에는 시나리오만 담긴다', () => {
    const url = new URL(
      shareUrl(toSnapshot(useWorld.getState()), 'https://example.com/?x=1#top'),
    )
    expect([...url.searchParams.keys()]).toEqual([SHARE_PARAM])
    expect(url.hash).toBe('')
    expect(decodeSnapshot(url.searchParams.get(SHARE_PARAM)!)?.scenario).toBe(
      'mid',
    )
  })

  it('이름을 붙여 저장하고 불러오고 지운다', async () => {
    const user = userEvent.setup()
    render(<ScenarioShare />)
    useWorld.getState().setSeaLevel(30)
    await user.type(
      screen.getByRole('textbox', { name: '저장할 이름' }),
      '30m 실험',
    )
    await user.click(screen.getByRole('button', { name: '저장' }))
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        '"30m 실험"을(를) 저장했습니다',
      ),
    )
    useWorld.getState().setSeaLevel(0)
    await user.click(
      await screen.findByRole('button', { name: '30m 실험 불러오기' }),
    )
    expect(useWorld.getState().seaLevel).toBe(30)
    await user.click(
      await screen.findByRole('button', { name: '30m 실험 지우기' }),
    )
    expect(
      screen.queryByRole('list', { name: '저장한 시나리오' }),
    ).not.toBeInTheDocument()
  })

  it('옛 이름(earth-plan)으로 저장한 시나리오도 불러와 새 키로 옮긴다', async () => {
    const item = {
      id: 'legacy-1',
      name: '옛 저장',
      savedAt: '2026-11-15T00:00:00.000Z',
      snapshot: toSnapshot(useWorld.getState()),
    }
    window.localStorage.setItem('earth-plan:saves', JSON.stringify([item]))
    render(<ScenarioShare />)
    expect(
      await screen.findByRole('button', { name: '옛 저장 불러오기' }),
    ).toBeInTheDocument()
    expect(window.localStorage.getItem('earth-plan:saves')).toBeNull()
    expect(window.localStorage.getItem('terranova:saves')).toContain('옛 저장')
  })

  it('저장소에서 모양이 다르거나 시나리오가 망가진 항목만 빼고 보여 준다', async () => {
    const snapshot = toSnapshot(useWorld.getState())
    const ok = { id: 'ok', name: '멀쩡한 저장', savedAt: 'x', snapshot }
    window.localStorage.setItem(
      'terranova:saves',
      JSON.stringify([
        ok,
        { ...ok, id: 'bad-name', name: 1 },
        { ...ok, id: 'bad-snapshot', snapshot: { ...snapshot, v: 2 } },
        { id: 'no-snapshot', name: '빈 저장', savedAt: 'x' },
        null,
      ]),
    )
    render(<ScenarioShare />)
    expect(
      await screen.findAllByRole('button', { name: /불러오기$/ }),
    ).toHaveLength(1)
    expect(
      await screen.findByRole('button', { name: '멀쩡한 저장 불러오기' }),
    ).toBeInTheDocument()
  })

  it('지우지 못하면 실패를 알리고 목록을 그대로 둔다', async () => {
    const user = userEvent.setup()
    render(<ScenarioShare />)
    await user.type(
      screen.getByRole('textbox', { name: '저장할 이름' }),
      '남길 실험',
    )
    await user.click(screen.getByRole('button', { name: '저장' }))
    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new DOMException('저장 공간 부족', 'QuotaExceededError')
      })
    await user.click(
      await screen.findByRole('button', { name: '남길 실험 지우기' }),
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      '"남길 실험"을(를) 지우지 못했습니다',
    )
    expect(
      await screen.findByRole('button', { name: '남길 실험 불러오기' }),
    ).toBeInTheDocument()
    setItem.mockRestore()
  })

  it('새 키로 옮기지 못하면 옛 키에서 그대로 지운다', async () => {
    const user = userEvent.setup()
    const item = {
      id: 'legacy-2',
      name: '옛 실험',
      savedAt: '2026-11-15T00:00:00.000Z',
      snapshot: toSnapshot(useWorld.getState()),
    }
    window.localStorage.setItem('earth-plan:saves', JSON.stringify([item]))
    const original = Storage.prototype.setItem
    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(function (this: Storage, key, value) {
        if (key === 'terranova:saves')
          throw new DOMException('저장 공간 부족', 'QuotaExceededError')
        original.call(this, key, value)
      })
    render(<ScenarioShare />)
    await user.click(
      await screen.findByRole('button', { name: '옛 실험 지우기' }),
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      '"옛 실험"을(를) 지웠습니다',
    )
    expect(window.localStorage.getItem('earth-plan:saves')).toBe('[]')
    setItem.mockRestore()
  })

  it('복사가 막히면 링크 칸을 보여 주고 안내한다', async () => {
    const user = userEvent.setup()
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error('denied')) },
    })
    render(<ScenarioShare />)
    await user.click(screen.getByRole('button', { name: '공유 링크 복사' }))
    const link = screen.getByRole<HTMLInputElement>('textbox', {
      name: '공유 링크',
    })
    expect(link.value).toContain(`?${SHARE_PARAM}=`)
    expect(screen.getByRole('status')).toHaveTextContent('직접 복사')
  })
})
