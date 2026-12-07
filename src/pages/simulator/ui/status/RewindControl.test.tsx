// RewindControl.tsx의 테스트입니다. 검사하는 주제: 시간 되감기 조작(시점 고르기·되돌리기·미션 중 막기).
// 저장소(useWorld)를 실제로 재생해 시점을 남긴 뒤, 사용자가 하듯 펼치고 고르고 누릅니다. 요소는 역할과 이름으로 찾습니다.

import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useWorld } from '../../model/world/store'
import { RewindControl } from './RewindControl'

/** 10년 속도로 재생해 0.1초짜리 걸음을 n번 진행(한 걸음에 1년) */
function play(steps: number) {
  act(() => {
    const world = useWorld.getState()
    world.setSpeed('decade')
    world.setRunning(true)
    for (let i = 0; i < steps; i++) useWorld.getState().tick(0.1)
    useWorld.getState().setRunning(false)
  })
}

describe('RewindControl', () => {
  beforeEach(() => act(() => useWorld.getState().reset()))

  it('재생하기 전에는 시점이 없다는 안내만 보여 준다', async () => {
    render(<RewindControl />)
    await userEvent.click(screen.getByText('시간 되감기'))
    expect(screen.getByText(/아직 남은 시점이 없습니다/)).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: '이 시점으로 되돌리기' }),
    ).toBeNull()
  })

  it('고른 시점으로 되돌리면 그때의 연도로 돌아간다', async () => {
    play(4)
    const first = useWorld.getState().checkpoints[0]
    render(<RewindControl />)
    await userEvent.click(screen.getByText('시간 되감기'))
    const select = await screen.findByRole('combobox', { name: '되돌릴 시점' })
    // 최근 시점이 맨 위에 옴
    const options = screen.getAllByRole('option')
    const { checkpoints } = useWorld.getState()
    expect(options).toHaveLength(checkpoints.length)
    expect(options[0]).toHaveValue(String(checkpoints.at(-1)?.year))
    await userEvent.selectOptions(select, String(first.year))
    await userEvent.click(
      screen.getByRole('button', { name: '이 시점으로 되돌리기' }),
    )
    expect(useWorld.getState().year).toBe(first.year)
  })

  it('미션 중에는 되돌릴 수 없다고 알린다', async () => {
    act(() => useWorld.getState().startMission('asteroid-2032'))
    play(2)
    render(<RewindControl />)
    await userEvent.click(screen.getByText('시간 되감기'))
    expect(
      await screen.findByText(/미션 중에는 되돌릴 수 없습니다/),
    ).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).toBeNull()
  })
})
