// MissionHud.tsx의 테스트입니다. 검사하는 주제: MissionHud.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 가짜 타이머(vi.useFakeTimers): setTimeout·setInterval의 시간을 테스트가 직접 넘깁니다(vi.advanceTimersByTime). 5초를 실제로 기다리지 않고도 "5초 뒤"를 검사할 수 있습니다. 끝나면 진짜 타이머로 되돌립니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).
// act: 상태를 바꾸는 코드를 감싸면 React가 그에 따른 다시 그리기와 이펙트를 모두 끝낸 뒤에 다음 줄로 넘어갑니다.
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.

import { act, render, screen } from '@testing-library/react'
import { MISSION_BY_ID } from '../../model/world/missions'
import { useWorld } from '../../model/world/store'
import { ANNOUNCE_MS, MissionHud } from './MissionHud'

describe('MissionHud', () => {
  beforeEach(() => useWorld.getState().reset())

  it('수치와 새 사건을 보여 주고 알린다', () => {
    render(<MissionHud />)
    expect(screen.getByText('해수면')).toBeInTheDocument()
    act(() => {
      useWorld.getState().setSeaLevel(5)
    })
    expect(screen.getByRole('status').textContent).toMatch(/경보: .*침수/)
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(1)
  })

  it('짧은 간격에 생긴 사건은 모아서 한 번만 알린다', () => {
    vi.useFakeTimers()
    try {
      render(<MissionHud />)
      const status = screen.getByRole('status')
      act(() => {
        useWorld.getState().setScenario('high')
      })
      expect(status.textContent).toMatch(/^알림: 배출 시나리오/)
      act(() => {
        useWorld.getState().setScenario('low')
        useWorld.getState().setScenario('mid')
      })
      // 간격이 지나기 전에는 그대로
      expect(status.textContent).toMatch(/^알림: 배출 시나리오/)
      act(() => vi.advanceTimersByTime(ANNOUNCE_MS))
      expect(status.textContent).toMatch(
        /^새 사건 2건\. 알림: 배출 시나리오: 중간/,
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('묶음 속 미션 사건 안내는 가장 최근 사건이 아니어도 먼저 함께 읽는다', () => {
    vi.useFakeTimers()
    try {
      render(<MissionHud />)
      const status = screen.getByRole('status')
      act(() => {
        useWorld.getState().startMission('solar-2031')
      })
      act(() => vi.advanceTimersByTime(ANNOUNCE_MS))
      // 1개월/초로 재생하다 G4 날짜를 지나면 미션 사건 안내와 폭풍 기록이 함께 생김
      act(() => {
        useWorld.setState({
          year: MISSION_BY_ID['solar-2031'].schedule[0].year - 1e-6,
        })
        useWorld.getState().setSpeed('month')
        useWorld.getState().setRunning(true)
        useWorld.getState().tick(0.1)
        useWorld.getState().setRunning(false)
      })
      act(() => vi.advanceTimersByTime(ANNOUNCE_MS))
      expect(status.textContent).toMatch(
        /^새 사건 2건\. 주의: 미션 사건: G4 .*1일 속도로 늦춥니다\. 주의: G4 심한 태양 폭풍\./,
      )
    } finally {
      vi.useRealTimers()
    }
  })
})
