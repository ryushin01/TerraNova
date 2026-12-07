// ExerciseStatus.tsx의 테스트입니다. 검사하는 주제: ExerciseStatus.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 가짜 타이머(vi.useFakeTimers): setTimeout·setInterval의 시간을 테스트가 직접 넘깁니다(vi.advanceTimersByTime). 5초를 실제로 기다리지 않고도 "5초 뒤"를 검사할 수 있습니다. 끝나면 진짜 타이머로 되돌립니다.
// act: 상태를 바꾸는 코드를 감싸면 React가 그에 따른 다시 그리기와 이펙트를 모두 끝낸 뒤에 다음 줄로 넘어갑니다.
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.

import { act, render, screen } from '@testing-library/react'
import { useMilitary } from '../../model/military/store'
import { useWorld } from '../../model/world/store'
import { ExerciseStatus } from './ExerciseStatus'

const initial = useMilitary.getState()

describe('ExerciseStatus', () => {
  beforeEach(() => {
    useMilitary.setState(initial, true)
    useWorld.getState().reset()
  })

  it('보이는 글은 짧은 요약, 화면 읽기에는 장면마다 대형·헬기까지 읽어 준다', () => {
    render(<ExerciseStatus />)
    expect(
      screen.getByText('훈련 2개 · 항공기 36기 · 함정 7척 · 헬기 2기'),
    ).toHaveAttribute('aria-hidden', 'true')
    const spoken = screen.getByText(/^대한민국 상공 공군 편대 비행: /)
    expect(spoken).toHaveClass('sr-only')
    expect(spoken.textContent).toMatch(
      /곡예 비행 편대 \(훈련기 8기\) V자\(쐐기\)/,
    )
    expect(spoken.textContent).toMatch(
      /태평양 연합 훈련: 항공기 20기 · 함정 7척/,
    )
    expect(spoken.textContent).toMatch(/헬기 갑판 대기/)
  })

  it('강한 태양 폭풍이면 비행 중단을 경고 색 글자로 덧붙인다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    render(<ExerciseStatus />)
    act(() => useWorld.getState().triggerSolarStorm('g5'))
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(
      screen.getAllByText(/강한 태양 폭풍\(위성 항법·통신 장애\)으로 비행 중단/)
        .length,
    ).toBeGreaterThan(0)
    vi.useRealTimers()
  })

  it('장면을 모두 끄면 없다고 알린다', () => {
    useMilitary.getState().setExercise('korea', false)
    useMilitary.getState().setExercise('pacific', false)
    render(<ExerciseStatus />)
    expect(screen.getByText('켜 둔 훈련 장면 없음')).toBeInTheDocument()
  })
})
