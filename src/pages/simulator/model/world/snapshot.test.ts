import { encodeSnapshot, toSnapshot } from './snapshot'
import {
  decodeSnapshot,
  parseSavedScenarios,
  parseSnapshot,
} from './snapshotSchema'
import { useWorld } from './store'

describe('시나리오 저장·공유', () => {
  beforeEach(() => useWorld.getState().reset())

  it('인코딩한 시나리오를 그대로 되돌리고, 불러오면 상태가 같아진다', () => {
    const world = useWorld.getState()
    world.setScenario('high')
    world.setSeaLevel(12.3)
    world.build('strait-dam', 'north-sea', { instant: true })
    world.select('amsterdam')
    const snapshot = toSnapshot(useWorld.getState())
    const code = encodeSnapshot(snapshot)
    expect(code).not.toMatch(/[+/=]/)
    expect(decodeSnapshot(code)).toEqual(snapshot)

    useWorld.getState().reset()
    useWorld.getState().loadSnapshot(snapshot, { ko: '테스트', en: 'test' })
    const loaded = useWorld.getState()
    expect(loaded.scenario).toBe('high')
    expect(loaded.seaLevel).toBeCloseTo(12.3)
    expect(loaded.structures[0]).toMatchObject({
      kind: 'strait-dam',
      siteId: 'north-sea',
    })
    expect(loaded.floodedCityIds).not.toContain('amsterdam')
    expect(loaded.events[0].text.ko).toContain('테스트 시나리오를 불러왔습니다')
  })

  it('망가지거나 조작된 값은 거부한다', () => {
    expect(decodeSnapshot('not-base64!!')).toBeNull()
    const good = toSnapshot(useWorld.getState())
    expect(parseSnapshot({ ...good, v: 2 })).toBeNull()
    expect(parseSnapshot({ ...good, scenario: 'evil' })).toBeNull()
    expect(parseSnapshot({ ...good, seaLevel: 1e9 })).toBeNull()
    expect(parseSnapshot({ ...good, selectedSiteId: 'nowhere' })).toBeNull()
    expect(
      parseSnapshot({
        ...good,
        structures: [['sea-wall', 'fuji', 2030, 2031]],
      }),
    ).toBeNull()
    expect(
      parseSnapshot({
        ...good,
        structures: [['solar-shade', 'orbit', 2030, 2031]],
      }),
    ).not.toBeNull()
  })

  it('원형 사슬의 이름(toString 등)을 시나리오·속도·구조물 종류로 받지 않는다', () => {
    const good = toSnapshot(useWorld.getState())
    expect(parseSnapshot({ ...good, scenario: 'toString' })).toBeNull()
    expect(parseSnapshot({ ...good, speed: 'constructor' })).toBeNull()
    expect(
      parseSnapshot({
        ...good,
        structures: [['toString', 'amsterdam', 2030, 2031]],
      }),
    ).toBeNull()
  })

  it('종류·범위·개수가 다른 값을 하나라도 담으면 거부한다', () => {
    const good = toSnapshot(useWorld.getState())
    const { year: _year, ...noYear } = good
    const entry = ['sea-wall', 'amsterdam', 2030, 2031]
    for (const bad of [
      null,
      'snapshot',
      [],
      noYear,
      { ...good, year: '2030' },
      { ...good, year: 1899 },
      { ...good, budget: Number.POSITIVE_INFINITY },
      { ...good, heldHour: 24.5 },
      { ...good, selectedSiteId: 1 },
      { ...good, structures: 'none' },
      { ...good, structures: Array.from({ length: 201 }, () => entry) },
      { ...good, structures: [[...entry, 'extra']] },
      { ...good, structures: [['sea-wall', 'amsterdam', 2030]] },
      { ...good, structures: [['sea-wall', 'amsterdam', 2030, 3101]] },
      { ...good, structures: [['solar-shade', 'global', 2030, 2031]] },
    ])
      expect(parseSnapshot(bad)).toBeNull()
    expect(
      parseSnapshot({
        ...good,
        selectedSiteId: 'amsterdam',
        structures: Array.from({ length: 200 }, () => entry),
      }),
    ).not.toBeNull()
  })

  it('통과한 값은 받은 그대로 돌려준다', () => {
    const good = toSnapshot(useWorld.getState())
    expect(parseSnapshot(good)).toBe(good)
  })

  it('저장 목록은 JSON 배열에서 모양이 맞는 항목만 꺼낸다', () => {
    const snapshot = toSnapshot(useWorld.getState())
    const ok = { id: 'a', name: '저장', savedAt: 'x', snapshot, extra: 1 }
    expect(parseSavedScenarios('{')).toEqual([])
    expect(parseSavedScenarios('{"id":"x"}')).toEqual([])
    expect(
      parseSavedScenarios(
        JSON.stringify([ok, { ...ok, savedAt: 0 }, { ...ok, snapshot: null }]),
      ),
    ).toEqual([{ id: 'a', name: '저장', savedAt: 'x', snapshot }])
  })
})
