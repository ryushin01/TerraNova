/**
 * 커버리지 요약(coverage/coverage-summary.json)을 Markdown 표로 만듭니다.
 * CI에서는 $GITHUB_STEP_SUMMARY에 덧붙여 실행 요약 화면에 보이고, 로컬에서는 화면에 찍습니다.
 *
 * 사용법: node scripts/coverage-summary.ts [요약 JSON 경로]
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const METRICS = ['lines', 'statements', 'functions', 'branches'] as const
type Metric = (typeof METRICS)[number]

interface Count {
  total: number
  covered: number
}

/** istanbul json-summary 모양 (파일 경로 → 지표별 개수, 그리고 total) */
export type CoverageSummary = Record<string, Record<Metric, Count>>

/** 표에 따로 보여 줄 범위 (src 기준 경로 접두사) */
export const GROUPS: ReadonlyArray<{ label: string; prefix: string }> = [
  {
    label: '재해 모델·해수면·쓰나미 (`model/world`)',
    prefix: 'pages/simulator/model/world/',
  },
  {
    label: '운항 우회 규칙 (`model/traffic`)',
    prefix: 'pages/simulator/model/traffic/',
  },
  {
    label: '오늘의 지구 파서 (`model/today`)',
    prefix: 'pages/simulator/model/today/',
  },
  {
    label: '시뮬레이터 화면 (`pages/simulator/ui`)',
    prefix: 'pages/simulator/ui/',
  },
  { label: '공용 (`shared`)', prefix: 'shared/' },
]

const percent = ({ covered, total }: Count) =>
  total === 0 ? '-' : `${((covered / total) * 100).toFixed(1)}%`

function sum(entries: Array<Record<Metric, Count>>): Record<Metric, Count> {
  const add = (metric: Metric): Count =>
    entries.reduce(
      (acc, entry) => ({
        total: acc.total + entry[metric].total,
        covered: acc.covered + entry[metric].covered,
      }),
      { total: 0, covered: 0 },
    )
  return {
    lines: add('lines'),
    statements: add('statements'),
    functions: add('functions'),
    branches: add('branches'),
  }
}

/** src 아래 상대 경로 (절대 경로·Windows 경로 모두) */
const relative = (file: string) =>
  file.replaceAll('\\', '/').split('/src/').at(-1) ?? file

export function coverageTable(summary: CoverageSummary): string {
  const files = Object.entries(summary).filter(([file]) => file !== 'total')
  const rows: Array<[string, Record<Metric, Count>]> = []
  const total: Record<Metric, Count> | undefined = summary.total
  if (total) rows.push(['**전체**', total])
  for (const { label, prefix } of GROUPS) {
    const entries = files
      .filter(([file]) => relative(file).startsWith(prefix))
      .map(([, entry]) => entry)
    if (entries.length > 0) rows.push([label, sum(entries)])
  }
  return [
    '### 커버리지',
    '',
    '| 범위 | 줄 | 문장 | 함수 | 분기 |',
    '| --- | --: | --: | --: | --: |',
    ...rows.map(
      ([label, entry]) =>
        `| ${label} | ${METRICS.map((metric) => percent(entry[metric])).join(' | ')} |`,
    ),
    '',
    '로직 계층(`model/world`·`model/traffic`·`model/today`)은 80%, 전체는 `vitest.config.ts`의 기준선 아래로 내려가면 실패합니다.',
    '',
  ].join('\n')
}

if (import.meta.main) {
  const file = resolve(process.argv[2] ?? 'coverage/coverage-summary.json')
  if (!existsSync(file)) {
    console.warn(`커버리지 요약이 없습니다: ${file}`)
  } else {
    const table = coverageTable(JSON.parse(readFileSync(file, 'utf8')))
    console.log(table)
    const target = process.env.GITHUB_STEP_SUMMARY
    if (target) appendFileSync(target, `${table}\n`)
  }
}
