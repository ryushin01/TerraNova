// frame.ts의 테스트입니다. 검사하는 주제: buildFrame.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.
// toBeCloseTo: 소수 계산은 오차가 있어(0.1 + 0.2 ≠ 0.3) 정확히 같은지가 아니라 "충분히 가까운지"를 봅니다.

import { useWorld } from './world/store'
import { buildFrame, buildSky } from './frame'

describe('buildFrame', () => {
  beforeEach(() => useWorld.getState().reset())

  it('태양 방향은 단위 벡터이고, 쓰나미 파면은 시간에 따라 넓어진다', () => {
    useWorld.getState().triggerTsunami('japan-trench', 9, 0)
    const clock = { cloudOffset: 0, lastTime: 0 }
    const a = buildFrame(useWorld.getState(), 2000, clock, 0)
    const b = buildFrame(useWorld.getState(), 6000, clock, 0)
    expect(Math.hypot(...a.sun)).toBeCloseTo(1)
    expect(b.waves[0].radius).toBeGreaterThan(a.waves[0].radius)
  })

  it('분화 직후 화산재와 분출 기둥이 생긴다', () => {
    useWorld.getState().triggerEruption('baekdu', 7, 0)
    const frame = buildFrame(
      useWorld.getState(),
      3000,
      { cloudOffset: 0, lastTime: 0 },
      0,
    )
    expect(frame.ashes).toHaveLength(1)
    expect(frame.plumes[0].age).toBeCloseTo(3)
  })

  it('재생 중일 때만 구름이 흐른다', () => {
    const clock = { cloudOffset: 0, lastTime: 0 }
    buildFrame(useWorld.getState(), 0, clock, 0.05)
    expect(clock.cloudOffset).toBe(0)
    useWorld.getState().setRunning(true)
    buildFrame(useWorld.getState(), 0, clock, 0.1)
    expect(clock.cloudOffset).toBeGreaterThan(0)
  })

  it('태양 폭풍 오로라는 밝아졌다가 1분이 안 돼 사라진다', () => {
    const clock = { cloudOffset: 0, lastTime: 0 }
    const at = (ms: number) =>
      buildFrame(useWorld.getState(), ms, clock, 0).aurora
    expect(at(0).strength).toBe(0)
    useWorld.getState().triggerSolarStorm('carrington', 0)
    expect(at(10_000)).toEqual({ strength: 1, lat: 22 })
    expect(at(40_000).strength).toBeCloseTo(0.5)
    expect(at(60_000).strength).toBe(0)
  })
})

describe('buildSky', () => {
  beforeEach(() => useWorld.getState().reset())

  it('달 방향은 단위 벡터이고, 빠른 속도에서는 태양처럼 고정한 시각을 써 하늘이 돌지 않는다', () => {
    const world = useWorld.getState()
    world.setSpeed('decade')
    const a = buildSky(useWorld.getState())
    expect(Math.hypot(...a.moon)).toBeCloseTo(1)
    // 같은 날짜 안에서 시각만 바뀌어도(고정 시각을 쓰므로) 하늘 회전각은 그대로
    useWorld.setState({ year: useWorld.getState().year + 0.1 / 365 })
    expect(buildSky(useWorld.getState()).angle).toBeCloseTo(a.angle, 0)
  })
})
