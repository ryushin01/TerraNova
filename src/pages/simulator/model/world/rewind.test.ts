// 시간 되감기를 검사합니다: 1년마다 시점이 남는지, 너무 많으면 솎는지, 되돌리면 그때의 해수면·예산·구조물로 돌아가고
// 뒤의 기록이 지워지는지, 미션 중에는 막는지. 저장소(useWorld)를 실제로 재생(tick)해 사용자가 겪는 흐름 그대로 봅니다.
import { recordCheckpoint, toCheckpoint } from './rewind'
import { useWorld } from './store'

/** 10년 속도로 재생해 0.1초짜리 걸음을 n번 진행(한 걸음에 1년) */
function play(steps: number) {
  const world = useWorld.getState()
  world.setSpeed('decade')
  world.setRunning(true)
  for (let i = 0; i < steps; i++) useWorld.getState().tick(0.1)
  useWorld.getState().setRunning(false)
}

describe('시간 되감기', () => {
  beforeEach(() => useWorld.getState().reset())

  it('재생하면 1년마다 되돌릴 시점이 남는다', () => {
    const start = useWorld.getState().year
    play(5)
    const years = useWorld.getState().checkpoints.map((c) => c.year)
    expect(years[0]).toBeCloseTo(start)
    expect(years).toHaveLength(5)
  })

  it('시점이 120개를 넘으면 하나 걸러 솎고 맨 처음 시점은 남긴다', () => {
    const state = useWorld.getState()
    let checkpoints = recordCheckpoint([], state)
    for (let i = 1; i <= 120; i++)
      checkpoints = recordCheckpoint(checkpoints, {
        ...state,
        year: state.year + i,
      })
    expect(checkpoints).toHaveLength(61)
    expect(checkpoints[0]).toEqual(toCheckpoint(state))
  })

  it('되돌리면 그때의 해수면·예산·구조물로 돌아가고, 뒤의 추이 기록과 시점은 지워진다', () => {
    play(3)
    const target = useWorld.getState().checkpoints[1]
    useWorld.getState().build('sea-wall', 'tokyo')
    play(5)
    expect(useWorld.getState().structures).toHaveLength(1)

    expect(useWorld.getState().rewindTo(target.year)).toBe(true)
    const after = useWorld.getState()
    expect(after.year).toBe(target.year)
    expect(after.seaLevel).toBe(target.seaLevel)
    expect(after.budget).toBe(target.budget)
    expect(after.structures).toHaveLength(0)
    expect(after.running).toBe(false)
    expect(after.history.at(-1)?.year).toBe(target.year)
    expect(after.history.every((p) => p.year <= target.year)).toBe(true)
    expect(after.checkpoints.every((c) => c.year < target.year)).toBe(true)
    expect(after.events[0].text.ko).toMatch(/로 되돌렸습니다/)
  })

  it('미션 중이거나 없는 시점이면 되돌리지 않는다', () => {
    play(2)
    expect(useWorld.getState().rewindTo(1999)).toBe(false)
    useWorld.getState().startMission('asteroid-2032')
    play(2)
    const year = useWorld.getState().checkpoints[0].year
    expect(useWorld.getState().rewindTo(year)).toBe(false)
  })

  it('미션을 그만둔 뒤 미션 중의 시점으로 되돌려도 미션이 다시 시작되지 않는다', () => {
    useWorld.getState().startMission('asteroid-2032')
    play(2)
    const year = useWorld.getState().checkpoints[0].year
    useWorld.getState().quitMission()

    expect(useWorld.getState().rewindTo(year)).toBe(true)
    expect(useWorld.getState().mission).toBeNull()
  })
})
