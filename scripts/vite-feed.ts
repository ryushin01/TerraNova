// RSS 피드(feed.xml)를 빌드할 때 만들어 사이트에 넣는 Vite 플러그인입니다.
// Vite 플러그인 = 빌드 과정의 정해진 시점(훅)에 끼어들어 파일을 더하거나 바꾸는 작은 프로그램.
// 오늘의 지구 자료와 CHANGELOG에서 항목을 뽑아 피드를 만듭니다. 빌드 때 만들므로 방문자의 브라우저는 외부 요청을 하지 않습니다.

import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import type {
  KpReading,
  TodayData,
  TodayQuake,
} from '../src/pages/simulator/model/today/today.ts'

/**
 * RSS 피드(feed.xml)를 빌드 때 만듭니다. 서버가 없는 정적 사이트라 방문자가 올 때 만들지 않고,
 * 배포할 때(매일 예약 배포 포함) 사이트에 넣는 자료로만 새로 씁니다. 외부 요청이 없습니다.
 * - 오늘의 지구 자료(public/data/today.json): 최근 지진과 지자기 Kp
 * - 변경 기록(CHANGELOG.md): 릴리스 소식
 * 같은 입력이면 같은 결과가 나오도록 현재 시각을 쓰지 않습니다(자료를 받은 시각을 갱신 시각으로 씀).
 */

/** 실제 서비스 주소 (src/shared/config의 SITE_URL과 같아야 하며 테스트가 지킵니다) */
export const SITE_URL = 'https://ryushin01.github.io/TerraNova/'
export const FEED_URL = `${SITE_URL}feed.xml`
const REPO_URL = 'https://github.com/ryushin01/TerraNova'
const USGS_EVENT_URL = 'https://earthquake.usgs.gov/earthquakes/eventpage/'

const MAX_QUAKES = 30
const MAX_RELEASES = 10
/** 피드 하나에 담는 항목의 상한 (지진 30 + 지자기 1 + 릴리스 10 = 41) */
export const MAX_ITEMS = MAX_QUAKES + 1 + MAX_RELEASES

export interface FeedItem {
  title: string
  link: string
  guid: string
  pubDate: Date
  description: string
}

export interface Release {
  version: string
  /** YYYY-MM-DD (한국 시각 기준 날짜) */
  date: string
  summary: string
}

/** XML 1.0에서 허용하지 않는 제어 문자(탭·줄바꿈 제외)를 지움 */
function stripControlCharacters(text: string): string {
  return Array.from(text)
    .filter((ch) => {
      const code = ch.charCodeAt(0)
      return code >= 0x20 || code === 0x09 || code === 0x0a || code === 0x0d
    })
    .join('')
}

/** XML 본문·속성에 안전하게 넣을 수 있게 바꿈 */
export function escapeXml(text: string): string {
  return stripControlCharacters(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** 마크다운 강조·코드 표시를 걷어낸 한 줄 글 */
function plain(markdown: string): string {
  return markdown
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

/** CHANGELOG.md의 "## x.y.z - YYYY-MM-DD" 절에서 최신 릴리스 소식을 뽑음 (첫 문단이 요약) */
export function parseChangelog(
  markdown: string,
  limit = MAX_RELEASES,
): Release[] {
  const releases: Release[] = []
  const sections = markdown.split(/^## /m).slice(1)
  for (const section of sections) {
    const [heading = '', ...rest] = section.split('\n')
    const match = /^(\d+\.\d+\.\d+) - (\d{4}-\d{2}-\d{2})\s*$/.exec(heading)
    if (!match) continue
    const [, version = '', date = ''] = match
    const paragraph: string[] = []
    for (const line of rest) {
      if (line.trim() === '') {
        if (paragraph.length > 0) break
        continue
      }
      // 첫 문단 없이 바로 목록이 나오면 요약이 없는 것으로 봄
      if (paragraph.length === 0 && /^\s*[-*]\s/.test(line)) break
      paragraph.push(line.trim())
    }
    releases.push({
      version,
      date,
      summary: plain(paragraph.join(' ')),
    })
    if (releases.length >= limit) break
  }
  return releases
}

function kstLabel(date: Date): string {
  const kst = new Date(date.getTime() + 9 * 3_600_000)
  return `${kst.toISOString().slice(0, 16).replace('T', ' ')} (한국 시각)`
}

function quakeItem(quake: TodayQuake): FeedItem {
  const place = quake.place.trim() || '위치 정보 없음'
  const tsunami = quake.tsunami ? ' USGS가 쓰나미 정보를 낸 지진입니다.' : ''
  return {
    title: `규모 ${quake.mag.toFixed(1)} 지진 — ${place}`,
    link: `${USGS_EVENT_URL}${encodeURIComponent(quake.id)}`,
    guid: `usgs:${quake.id}`,
    pubDate: new Date(quake.time),
    description:
      `규모 ${quake.mag.toFixed(1)}, 깊이 ${quake.depthKm}km, ` +
      `위도 ${quake.lat}·경도 ${quake.lon}. 출처: USGS(지난 7일 규모 4.5 이상 지진).` +
      `${tsunami} TerraNova의 오늘의 지구에서 지도 위에 볼 수 있습니다.`,
  }
}

function kpLabel(kp: number): string {
  if (kp >= 5) return `지자기 폭풍 G${Math.min(Math.floor(kp) - 4, 5)}`
  if (kp >= 4) return '지자기 활동이 활발함'
  return '지자기가 조용함'
}

/** 최근 24시간(3시간 간격 8번)의 가장 높은 Kp와 가장 최근 값을 하나의 항목으로 */
function kpItem(readings: KpReading[]): FeedItem | null {
  const recent = readings.slice(-8)
  const latest = recent.at(-1)
  if (!latest) return null
  const peak = recent.reduce((best, r) => (r.kp > best.kp ? r : best), latest)
  const time = new Date(peak.time)
  if (Number.isNaN(time.getTime())) return null
  return {
    title: `지자기 Kp ${peak.kp} — ${kpLabel(peak.kp)}`,
    link: SITE_URL,
    guid: `noaa-kp:${peak.time}`,
    pubDate: time,
    description:
      `최근 24시간 3시간 간격 지자기 Kp 지수의 최댓값은 ${peak.kp}(${kstLabel(time)})입니다. ` +
      `가장 최근 값은 ${latest.kp}입니다. 출처: NOAA 우주기상예측센터(SWPC).`,
  }
}

function releaseItem(release: Release): FeedItem {
  return {
    title: `TerraNova v${release.version} 릴리스`,
    link: `${REPO_URL}/releases/tag/v${release.version}`,
    guid: `release:v${release.version}`,
    pubDate: new Date(`${release.date}T00:00:00+09:00`),
    description:
      release.summary || `TerraNova ${release.version}을 배포했습니다.`,
  }
}

/** 최근 순으로 정렬한 피드 항목 (날짜가 같으면 guid 순, 상한 MAX_ITEMS) */
export function feedItems(
  today: TodayData | null,
  releases: Release[],
): FeedItem[] {
  const items: FeedItem[] = []
  if (today) {
    items.push(...today.quakes.slice(0, MAX_QUAKES).map(quakeItem))
    const kp = kpItem(today.kp)
    if (kp) items.push(kp)
  }
  items.push(...releases.slice(0, MAX_RELEASES).map(releaseItem))
  return items
    .filter((item) => !Number.isNaN(item.pubDate.getTime()))
    .sort(
      (a, b) =>
        b.pubDate.getTime() - a.pubDate.getTime() ||
        a.guid.localeCompare(b.guid),
    )
    .slice(0, MAX_ITEMS)
}

/** RSS 2.0 문서 (RFC 822 날짜는 UTC로 씀) */
export function renderFeed(items: FeedItem[], updatedAt: Date): string {
  const lines = items.map((item) =>
    [
      '    <item>',
      `      <title>${escapeXml(item.title)}</title>`,
      `      <link>${escapeXml(item.link)}</link>`,
      `      <guid isPermaLink="false">${escapeXml(item.guid)}</guid>`,
      `      <pubDate>${item.pubDate.toUTCString()}</pubDate>`,
      `      <description>${escapeXml(item.description)}</description>`,
      '    </item>',
    ].join('\n'),
  )
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>TerraNova — 오늘의 지구와 릴리스 소식</title>',
    `    <link>${SITE_URL}</link>`,
    `    <atom:link href="${FEED_URL}" rel="self" type="application/rss+xml" />`,
    '    <description>3D 지구 시뮬레이터 TerraNova의 오늘의 지구(실제 지진·지자기 Kp 기록)와 새 릴리스 소식입니다.</description>',
    '    <language>ko</language>',
    `    <lastBuildDate>${updatedAt.toUTCString()}</lastBuildDate>`,
    ...lines,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n')
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** public/data/today.json 내용을 검사해 쓸 수 있는 것만 남김 (모양이 이상하면 null) */
export function readToday(json: unknown): TodayData | null {
  if (!isRecord(json) || typeof json.fetchedAt !== 'string') return null
  if (Number.isNaN(Date.parse(json.fetchedAt))) return null
  const quakes = (Array.isArray(json.quakes) ? json.quakes : []).filter(
    (q): q is TodayQuake =>
      isRecord(q) &&
      typeof q.id === 'string' &&
      typeof q.time === 'number' &&
      typeof q.mag === 'number' &&
      typeof q.depthKm === 'number' &&
      typeof q.lat === 'number' &&
      typeof q.lon === 'number' &&
      typeof q.place === 'string' &&
      typeof q.tsunami === 'boolean',
  )
  const kp = (Array.isArray(json.kp) ? json.kp : []).filter(
    (r): r is KpReading =>
      isRecord(r) && typeof r.time === 'string' && typeof r.kp === 'number',
  )
  return { fetchedAt: json.fetchedAt, quakes, kp }
}

/** 저장소 파일(오늘의 지구 자료·변경 기록)로 feed.xml 내용을 만듦 */
export function buildFeed(root: string, publicDir = resolve(root, 'public')) {
  const todayFile = resolve(publicDir, 'data/today.json')
  const changelogFile = resolve(root, 'CHANGELOG.md')
  const today = existsSync(todayFile)
    ? readToday(JSON.parse(readFileSync(todayFile, 'utf8')) as unknown)
    : null
  const releases = existsSync(changelogFile)
    ? parseChangelog(readFileSync(changelogFile, 'utf8'))
    : []
  const items = feedItems(today, releases)
  // 갱신 시각: 자료를 받은 시각과 가장 최근 항목 중 더 늦은 때 (항목이 갱신 시각보다 미래가 되지 않게)
  const updatedAt = new Date(
    Math.max(
      today ? Date.parse(today.fetchedAt) : 0,
      items[0]?.pubDate.getTime() ?? 0,
    ),
  )
  return renderFeed(items, updatedAt)
}

/** emitFeed가 필요로 하는 Rollup·Vite 플러그인 문맥의 일부 */
export interface FeedContext {
  environment: {
    name: string
    config: { root: string; publicDir: string | false }
  }
  emitFile: (file: {
    type: 'asset'
    fileName: string
    source: string
  }) => unknown
}

/** 브라우저용 빌드 결과(dist/client)에만 feed.xml을 넣음. 서버·Storybook 빌드에는 넣지 않음 */
export function emitFeed(context: FeedContext): boolean {
  if (context.environment.name !== 'client') return false
  const { root, publicDir } = context.environment.config
  context.emitFile({
    type: 'asset',
    fileName: 'feed.xml',
    source: buildFeed(root, publicDir || undefined),
  })
  return true
}

/** 빌드 때 feed.xml을 만들어 넣는 Vite 플러그인 */
export function feedPlugin(): Plugin {
  return {
    name: 'terranova:feed',
    apply: 'build',
    generateBundle() {
      emitFeed(this)
    },
  }
}
