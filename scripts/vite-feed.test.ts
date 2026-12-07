// vite-feed.ts의 테스트입니다. 검사하는 주제: RSS 피드 빌드 도구.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.

import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import {
  FEED_URL as CONFIG_FEED_URL,
  SITE_URL as CONFIG_SITE_URL,
} from '../src/shared/config'
import type { TodayData } from '../src/pages/simulator/model/today/today.ts'
import {
  FEED_URL,
  MAX_ITEMS,
  SITE_URL,
  buildFeed,
  emitFeed,
  escapeXml,
  feedItems,
  parseChangelog,
  readToday,
  renderFeed,
} from './vite-feed'

const CHANGELOG = `# 변경 기록

## 1.6.0 - 2026-11-21

실제 궤도 역학으로 도는 **군사·민간 인공위성**과 \`전투기 편대\`를 더합니다.

- 새 기능: 위성 32기
- 테스트: 오프라인 E2E

## 1.5.0 - 2026-11-20

실제 지구 기록을 보여 주는 **오늘의 지구**를 더합니다.

## 1.4.0 - 2026-11-19

- 새 기능: 요약 문단 없이 바로 목록

## 소개

이 절은 버전 절이 아닙니다.
`

const TODAY: TodayData = {
  fetchedAt: '2026-11-22T21:10:00Z',
  quakes: [
    {
      id: 'us7000a',
      time: Date.parse('2026-11-22T18:00:00Z'),
      mag: 5.4,
      depthKm: 10,
      lat: 9.79,
      lon: 57.75,
      place: 'Carlsberg Ridge',
      tsunami: false,
    },
    {
      id: 'nc7000b',
      time: Date.parse('2026-11-22T12:30:00Z'),
      mag: 4.98,
      depthKm: 7,
      lat: 36.59,
      lon: -121.22,
      place: '10 km NW of Pinnacles & <Bay>, CA',
      tsunami: true,
    },
  ],
  kp: [
    { time: '2026-11-22T00:00:00Z', kp: 2 },
    { time: '2026-11-22T03:00:00Z', kp: 5.33 },
    { time: '2026-11-22T06:00:00Z', kp: 3 },
    { time: '2026-11-22T09:00:00Z', kp: 2.33 },
    { time: '2026-11-22T12:00:00Z', kp: 1.67 },
    { time: '2026-11-22T15:00:00Z', kp: 1.33 },
    { time: '2026-11-22T18:00:00Z', kp: 1 },
    { time: '2026-11-22T21:00:00Z', kp: 1.67 },
  ],
}

/** 저장소 폴더를 흉내 낸 임시 폴더 */
function fakeRepo(today: unknown, changelog = CHANGELOG): string {
  const dir = mkdtempSync(join(tmpdir(), 'tn-feed-'))
  const files: Record<string, string> = { 'CHANGELOG.md': changelog }
  if (today !== undefined)
    files['public/data/today.json'] = JSON.stringify(today)
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), content)
  }
  return dir
}

function parse(xml: string): Document {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  expect(doc.querySelector('parsererror')).toBeNull()
  return doc
}

describe('RSS 피드 빌드 도구', () => {
  it('사이트 주소가 사이트 설정(canonical)과 같다', () => {
    expect(SITE_URL).toBe(CONFIG_SITE_URL)
    expect(FEED_URL).toBe(CONFIG_FEED_URL)
  })

  it('XML에 넣을 글자를 안전하게 바꾸고 쓸 수 없는 제어 문자는 지운다', () => {
    expect(escapeXml(`Tom & Jerry <b> "큰" '작은'`)).toBe(
      'Tom &amp; Jerry &lt;b&gt; &quot;큰&quot; &apos;작은&apos;',
    )
    expect(escapeXml('a\u0000b\u0008c\td\ne')).toBe('abc\td\ne')
  })

  describe('변경 기록에서 릴리스 소식 뽑기', () => {
    it('버전 절의 첫 문단을 요약으로, 마크다운 표시는 걷어낸다', () => {
      expect(parseChangelog(CHANGELOG)).toEqual([
        {
          version: '1.6.0',
          date: '2026-11-21',
          summary:
            '실제 궤도 역학으로 도는 군사·민간 인공위성과 전투기 편대를 더합니다.',
        },
        {
          version: '1.5.0',
          date: '2026-11-20',
          summary: '실제 지구 기록을 보여 주는 오늘의 지구를 더합니다.',
        },
        // 문단 없이 바로 목록이면 요약이 비어 있음, "## 소개" 같은 절은 건너뜀
        { version: '1.4.0', date: '2026-11-19', summary: '' },
      ])
    })

    it('개수 상한을 지킨다', () => {
      expect(parseChangelog(CHANGELOG, 2).map((r) => r.version)).toEqual([
        '1.6.0',
        '1.5.0',
      ])
    })
  })

  describe('피드 항목', () => {
    const items = feedItems(TODAY, parseChangelog(CHANGELOG))

    it('지진·지자기 Kp·릴리스를 최근 순으로 담는다', () => {
      const times = items.map((item) => item.pubDate.getTime())
      expect(times).toEqual([...times].sort((a, b) => b - a))
      expect(items.map((item) => item.guid)).toEqual([
        'usgs:us7000a',
        'usgs:nc7000b',
        'noaa-kp:2026-11-22T03:00:00Z',
        'release:v1.6.0',
        'release:v1.5.0',
        'release:v1.4.0',
      ])
    })

    it('지진 항목: 규모·위치를 제목에, USGS 이벤트 쪽을 링크로 쓴다', () => {
      const quake = items.find((i) => i.guid === 'usgs:us7000a')
      expect(quake?.title).toBe('규모 5.4 지진 — Carlsberg Ridge')
      expect(quake?.link).toBe(
        'https://earthquake.usgs.gov/earthquakes/eventpage/us7000a',
      )
      expect(quake?.description).toContain('깊이 10km')
      const tsunami = items.find((i) => i.guid === 'usgs:nc7000b')
      expect(tsunami?.description).toContain('쓰나미 정보를 낸 지진')
    })

    it('지자기 항목: 최근 24시간의 가장 높은 Kp와 폭풍 단계를 알린다', () => {
      const kp = items.find((i) => i.guid.startsWith('noaa-kp:'))
      expect(kp?.title).toBe('지자기 Kp 5.33 — 지자기 폭풍 G1')
      expect(kp?.description).toContain('가장 최근 값은 1.67')
      expect(kp?.link).toBe(SITE_URL)
    })

    it('릴리스 항목: GitHub 릴리스 쪽을 링크로 쓴다', () => {
      const release = items.find((i) => i.guid === 'release:v1.6.0')
      expect(release?.title).toBe('TerraNova v1.6.0 릴리스')
      expect(release?.link).toBe(
        'https://github.com/ryushin01/TerraNova/releases/tag/v1.6.0',
      )
    })

    it('항목 수 상한을 지키고, 자료가 없어도 릴리스만으로 만든다', () => {
      const many: TodayData = {
        ...TODAY,
        quakes: Array.from({ length: 80 }, (_, i) => ({
          ...TODAY.quakes[0]!,
          id: `q${i}`,
          time: Date.parse('2026-11-22T18:00:00Z') - i * 60_000,
        })),
      }
      const releases = Array.from({ length: 30 }, (_, i) => ({
        version: `1.${i}.0`,
        date: '2026-01-01',
        summary: '',
      }))
      expect(feedItems(many, releases)).toHaveLength(MAX_ITEMS)
      expect(feedItems(null, releases.slice(0, 3))).toHaveLength(3)
    })
  })

  describe('RSS 2.0 문서', () => {
    const xml = renderFeed(
      feedItems(TODAY, parseChangelog(CHANGELOG)),
      new Date(TODAY.fetchedAt),
    )
    const doc = parse(xml)

    it('올바른 XML이고 채널 정보(제목·주소·설명·언어·갱신 시각)가 있다', () => {
      expect(doc.documentElement.tagName).toBe('rss')
      expect(doc.documentElement.getAttribute('version')).toBe('2.0')
      const channel = doc.querySelector('channel')
      expect(channel?.querySelector(':scope > title')?.textContent).toContain(
        'TerraNova',
      )
      expect(channel?.querySelector(':scope > link')?.textContent).toBe(
        SITE_URL,
      )
      expect(
        channel?.querySelector(':scope > description')?.textContent,
      ).not.toBe('')
      expect(channel?.querySelector(':scope > language')?.textContent).toBe(
        'ko',
      )
      expect(
        channel?.querySelector(':scope > lastBuildDate')?.textContent,
      ).toBe('Sun, 22 Nov 2026 21:10:00 GMT')
      // 피드가 자기 주소를 알림(atom:link rel=self)
      expect(xml).toContain(
        `<atom:link href="${FEED_URL}" rel="self" type="application/rss+xml" />`,
      )
    })

    it('모든 항목에 제목·링크·guid·pubDate·설명이 있고 링크는 절대 주소다', () => {
      const entries = [...doc.querySelectorAll('item')]
      expect(entries).toHaveLength(6)
      for (const entry of entries) {
        for (const tag of ['title', 'link', 'guid', 'pubDate', 'description']) {
          expect(entry.querySelector(tag)?.textContent?.trim()).toBeTruthy()
        }
        expect(entry.querySelector('link')?.textContent).toMatch(/^https:\/\//)
        expect(entry.querySelector('pubDate')?.textContent).toMatch(
          /^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/,
        )
        expect(entry.querySelector('guid')?.getAttribute('isPermaLink')).toBe(
          'false',
        )
      }
    })

    it('&·< 같은 글자가 들어간 위치 이름도 XML이 깨지지 않고 원래대로 읽힌다', () => {
      const titles = [...doc.querySelectorAll('item > title')].map(
        (t) => t.textContent,
      )
      expect(titles).toContain(
        '규모 5.0 지진 — 10 km NW of Pinnacles & <Bay>, CA',
      )
    })
  })

  describe('저장소 파일로 만들기', () => {
    it('같은 입력이면 같은 피드, 자료가 바뀌면 다른 피드가 된다', () => {
      const same = buildFeed(fakeRepo(TODAY))
      expect(buildFeed(fakeRepo(TODAY))).toBe(same)
      const next: TodayData = {
        ...TODAY,
        fetchedAt: '2026-11-23T21:10:00Z',
        quakes: [
          {
            ...TODAY.quakes[0]!,
            id: 'us7000c',
            time: Date.parse('2026-11-23T05:00:00Z'),
          },
          ...TODAY.quakes,
        ],
      }
      const changed = buildFeed(fakeRepo(next))
      expect(changed).not.toBe(same)
      expect(changed).toContain('usgs:us7000c')
      expect(changed).toContain('Mon, 23 Nov 2026 21:10:00 GMT')
    })

    it('갱신 시각은 자료를 받은 시각과 가장 최근 항목 중 더 늦은 때다', () => {
      // 자료가 오래돼 가장 최근 항목(릴리스 2026-11-21 00:00 한국 시각)이 더 늦음
      const stale: TodayData = { ...TODAY, fetchedAt: '2026-11-01T00:00:00Z' }
      const doc = parse(buildFeed(fakeRepo({ ...stale, quakes: [], kp: [] })))
      expect(doc.querySelector('lastBuildDate')?.textContent).toBe(
        'Fri, 20 Nov 2026 15:00:00 GMT',
      )
    })

    it('오늘의 지구 자료가 없거나 모양이 이상해도 릴리스 소식으로 피드를 만든다', () => {
      for (const today of [undefined, { fetchedAt: 'x' }, 'text', null]) {
        const doc = parse(buildFeed(fakeRepo(today)))
        const guids = [...doc.querySelectorAll('item > guid')].map(
          (g) => g.textContent,
        )
        expect(guids).toEqual([
          'release:v1.6.0',
          'release:v1.5.0',
          'release:v1.4.0',
        ])
      }
    })

    it('자료 중 모양이 잘못된 항목만 걸러낸다', () => {
      const today = readToday({
        fetchedAt: '2026-11-22T21:10:00Z',
        quakes: [TODAY.quakes[0], { id: 1 }, 'x'],
        kp: [{ time: '2026-11-22T21:00:00Z', kp: 2 }, { kp: 'a' }],
      })
      expect(today?.quakes).toHaveLength(1)
      expect(today?.kp).toHaveLength(1)
    })

    it('실제 저장소의 자료와 변경 기록으로도 올바른 피드가 만들어진다', () => {
      const doc = parse(buildFeed(resolve(import.meta.dirname, '..')))
      const items = [...doc.querySelectorAll('item')]
      expect(items.length).toBeGreaterThan(5)
      expect(
        items.some((i) =>
          i.querySelector('guid')?.textContent?.startsWith('release:v'),
        ),
      ).toBe(true)
    })
  })

  describe('Vite 플러그인', () => {
    const context = (name: string, root: string) => {
      const emitted: { fileName: string; source: string }[] = []
      return {
        emitted,
        context: {
          environment: { name, config: { root, publicDir: false as const } },
          emitFile: (file: { fileName: string; source: string }) =>
            emitted.push(file),
        },
      }
    }

    it('브라우저용 빌드(client)에만 feed.xml 파일을 넣는다', () => {
      const root = fakeRepo(TODAY)
      const client = context('client', root)
      expect(emitFeed(client.context)).toBe(true)
      expect(client.emitted).toHaveLength(1)
      expect(client.emitted[0]?.fileName).toBe('feed.xml')
      expect(client.emitted[0]?.source).toContain('<rss version="2.0"')

      const ssr = context('ssr', root)
      expect(emitFeed(ssr.context)).toBe(false)
      expect(ssr.emitted).toHaveLength(0)
    })
  })
})
