// fetch-today.ts의 테스트입니다. 검사하는 주제: 오늘의 지구 자료 받기 (배포 때).
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.
// 감시(vi.spyOn): 있는 함수를 그대로 두거나 가짜로 바꾸면서 "불렸는지, 무엇으로 불렸는지"를 기록합니다.
// 가짜 함수(vi.fn): 콜백 자리에 넣어 불린 횟수와 인자를 확인합니다.

import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseTodayData } from '../src/pages/simulator/model/today/parse'
import { SOURCES, updateToday } from './fetch-today'

const usgs = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      id: 'us1',
      properties: { mag: 6.6, place: 'Tual', time: 1_795_000_000_000 },
      geometry: { type: 'Point', coordinates: [131.46, -6.02, 68] },
    },
  ],
}
const kp = [{ time_tag: '2026-11-20T18:00:00', Kp: 2.33 }]

/** 주소마다 정해진 응답을 돌려주는 fetch 대역 */
function fakeFetch(responses: Record<string, unknown>) {
  return vi.fn(async (url: string | URL | Request) => {
    const key = String(url)
    if (!(key in responses)) throw new TypeError('network')
    const body = responses[key]
    return body instanceof Response ? body : Response.json(body)
  })
}

describe('오늘의 지구 자료 받기 (배포 때)', () => {
  const now = new Date('2026-11-20T21:00:00.123Z')
  const out = () => join(mkdtempSync(join(tmpdir(), 'tn-today-')), 'today.json')

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('USGS 지진과 NOAA Kp를 받아 자료 파일로 쓴다', async () => {
    const file = out()
    const ok = await updateToday(
      file,
      fakeFetch({ [SOURCES.quakes]: usgs, [SOURCES.kp]: kp }),
      now,
    )
    expect(ok).toBe(true)
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({
      fetchedAt: '2026-11-20T21:00:00Z',
      quakes: [
        {
          id: 'us1',
          time: 1_795_000_000_000,
          mag: 6.6,
          depthKm: 68,
          lat: -6.02,
          lon: 131.46,
          place: 'Tual',
          tsunami: false,
        },
      ],
      kp: [{ time: '2026-11-20T18:00:00Z', kp: 2.33 }],
    })
  })

  it('받지 못하거나 응답이 이상하면 마지막 자료를 그대로 두고, 배포는 멈추지 않는다', async () => {
    for (const fetchImpl of [
      fakeFetch({ [SOURCES.quakes]: usgs }),
      fakeFetch({
        [SOURCES.quakes]: usgs,
        [SOURCES.kp]: new Response('busy', { status: 503 }),
      }),
      fakeFetch({ [SOURCES.quakes]: { features: [] }, [SOURCES.kp]: kp }),
    ]) {
      const file = out()
      writeFileSync(file, 'previous')
      await expect(updateToday(file, fetchImpl, now)).resolves.toBe(false)
      expect(readFileSync(file, 'utf8')).toBe('previous')
    }
  })

  it('받지 못하면 남겨 둔 자료가 언제 것인지 알리고, Actions에서는 실행 요약에 보이는 경고로 남긴다', async () => {
    const file = out()
    const kept = {
      fetchedAt: '2026-11-10T21:00:00Z',
      quakes: [
        {
          id: 'us1',
          time: 1_795_000_000_000,
          mag: 6.6,
          depthKm: 68,
          lat: -6.02,
          lon: 131.46,
          place: 'Tual',
          tsunami: false,
        },
      ],
      kp: [{ time: '2026-11-10T18:00:00Z', kp: 2.33 }],
    }
    writeFileSync(file, JSON.stringify(kept))
    const failing = fakeFetch({ [SOURCES.quakes]: usgs })

    // CI에서는 GITHUB_ACTIONS가 이미 켜져 있으므로 로컬 모습부터 보려고 끔
    vi.stubEnv('GITHUB_ACTIONS', '')
    await updateToday(file, failing, now)
    expect(console.warn).toHaveBeenLastCalledWith(
      expect.stringMatching(/^오늘의 지구.*2026-11-10T21:00:00Z, 10일 전/),
    )

    vi.stubEnv('GITHUB_ACTIONS', 'true')
    await updateToday(file, failing, now)
    expect(console.warn).toHaveBeenLastCalledWith(
      expect.stringMatching(/^::warning title=.+::.*10일 전/),
    )
    vi.unstubAllEnvs()
  })

  it('받지 못한 날 그대로 배포하는 저장소의 마지막 자료와 코드에 넣는 스냅숏도 모양이 맞다', () => {
    for (const file of [
      'public/data/today.json',
      'src/pages/simulator/api/today-snapshot.json',
    ]) {
      const data = parseTodayData(JSON.parse(readFileSync(file, 'utf8')))
      expect(data, file).not.toBeNull()
      expect(data?.quakes.length, file).toBeGreaterThan(0)
      expect(data?.kp.length, file).toBeGreaterThan(0)
    }
  })
})
