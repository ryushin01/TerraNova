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
