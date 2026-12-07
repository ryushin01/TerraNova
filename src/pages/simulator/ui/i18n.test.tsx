// 테스트 파일입니다. 검사하는 주제: 언어 전환.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 사용자 입력 흉내(@testing-library/user-event): 클릭·타이핑·Tab 키를 실제 사용자처럼 차례로 일으킵니다. 이벤트 하나만 쏘는 fireEvent보다 실제 동작에 가깝습니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).
// act: 상태를 바꾸는 코드를 감싸면 React가 그에 따른 다시 그리기와 이펙트를 모두 끝낸 뒤에 다음 줄로 넘어갑니다.
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.

import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocale } from '@/shared/i18n'
import { useWorld } from '../model/world/store'
import { ControlPanel } from './panels/ControlPanel'
import { MissionHud } from './status/MissionHud'
import { MESSAGES } from './messages'

describe('언어 전환', () => {
  beforeEach(() => {
    useLocale.setState({ locale: 'ko' })
    useWorld.getState().reset()
  })
  afterEach(() => useLocale.setState({ locale: 'ko' }))

  it('모든 문구에 한국어와 영어가 있다', () => {
    for (const [key, [ko, en]] of Object.entries(MESSAGES)) {
      expect(ko, key).toBeTruthy()
      expect(en, key).toBeTruthy()
      // 자리 표시가 두 언어에서 같아야 함
      const slots = (text: string) =>
        [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
      expect(slots(en), key).toEqual(slots(ko))
    }
  })

  it('영어로 바꾸면 탭과 지난 사건 기록까지 영어로 보인다', async () => {
    render(
      <>
        <ControlPanel />
        <MissionHud />
      </>,
    )
    act(() => {
      useWorld.getState().triggerEruption('vesuvius', 5, 0)
    })
    expect(screen.getByRole('tab', { name: '해수면' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: '사건 기록' })).toHaveTextContent(
      '베수비오 분화',
    )
    act(() => useLocale.getState().setLocale('en'))
    expect(screen.getByRole('tab', { name: 'Sea' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Event log' })).toHaveTextContent(
      'Vesuvius erupts at VEI 5',
    )
    await userEvent.click(screen.getByRole('tab', { name: 'Volcano' }))
    // 화산 패널은 따로 받는 코드(lazy)라 조금 늦게 나타나므로 findByRole로 기다립니다
    expect(
      await screen.findByRole('button', { name: /Erupt / }),
    ).toBeInTheDocument()
  })
})
