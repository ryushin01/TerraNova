/**
 * CI와 같은 검사를 한 명령으로: `pnpm check` (모두) 또는 `pnpm check <단계…> [-- 넘길 인자]`.
 * CI(.github/workflows/ci.yml)도 일마다 이 스크립트를 불러, 로컬과 CI가 같은 순서·같은 명령을 씁니다.
 *
 *   pnpm check                     # static → test → build → e2e → lighthouse
 *   pnpm check static build        # 정적 검사와 빌드·예산만
 *   pnpm check e2e -- --shard=1/3  # E2E 셋 중 첫째 몫 (먼저 build)
 *
 * 단계마다 걸린 시간을 찍고, CI에서는 실행 요약($GITHUB_STEP_SUMMARY)에도 남깁니다.
 */
import { spawnSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'

interface Command {
  script: string
  /** 앞 명령이 실패해도 돌림 (실패한 커버리지도 표로 남기도록) */
  always?: boolean
}

export const STAGES = {
  /** 린트·CSS 린트·FSD·형식·타입 */
  static: [
    { script: 'lint' },
    { script: 'lint:css' },
    { script: 'lint:fsd' },
    { script: 'format:check' },
    { script: 'typecheck' },
  ],
  /** 단위(jsdom) + 스토리(브라우저 모드, axe 오류면 실패) 커버리지, 요약 표 */
  test: [
    { script: 'test:coverage' },
    { script: 'coverage:summary', always: true },
  ],
  /** 사이트 + Storybook 빌드, 코드 묶음 예산 */
  build: [{ script: 'build:all' }, { script: 'size' }],
  /** 프로덕션 빌드 E2E (화면·흐름·오프라인·시각 회귀·axe·프레임 기록) */
  e2e: [{ script: 'test:e2e' }],
  /** Lighthouse (기준: lighthouserc.cjs) */
  lighthouse: [{ script: 'lighthouse' }],
} satisfies Record<string, Command[]>

export type Stage = keyof typeof STAGES

const isStage = (name: string): name is Stage => Object.hasOwn(STAGES, name)

/** 인자에서 단계 목록과 마지막 단계 명령에 넘길 인자(`-`로 시작하는 것과 `--` 뒤)를 나눔 */
export function parseArgs(argv: readonly string[]): {
  stages: Stage[]
  passthrough: string[]
} {
  const split = argv.indexOf('--')
  const before = split === -1 ? argv : argv.slice(0, split)
  const after = split === -1 ? [] : argv.slice(split + 1)
  // -로 시작하거나 경로(/)인 인자는 명령에 넘김 (예: e2e/offline.spec.ts, --shard=1/2)
  const forwarded = (arg: string) => arg.startsWith('-') || arg.includes('/')
  const names = before.filter((arg) => !forwarded(arg))
  const passthrough = [...before.filter(forwarded), ...after]
  const unknown = names.filter((name) => !isStage(name))
  if (unknown.length > 0)
    throw new Error(
      `모르는 단계: ${unknown.join(', ')} (가능: ${Object.keys(STAGES).join(', ')})`,
    )
  const stages = names.filter(isStage)
  return {
    stages: stages.length > 0 ? stages : Object.keys(STAGES).filter(isStage),
    passthrough,
  }
}

function run(script: string, args: readonly string[]): number {
  const started = performance.now()
  console.log(`\n▶ pnpm ${script} ${args.join(' ')}`.trimEnd())
  const result = spawnSync('pnpm', ['run', script, ...args], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  const seconds = (performance.now() - started) / 1000
  console.log(`◀ ${script} ${seconds.toFixed(1)}초`)
  timings.push([script, seconds, result.status ?? 1])
  return result.status ?? 1
}

const timings: Array<[string, number, number]> = []

function report() {
  const lines = [
    '### 검사 시간',
    '',
    '| 명령 | 시간 | 결과 |',
    '| --- | --: | --- |',
    ...timings.map(
      ([script, seconds, status]) =>
        `| \`pnpm ${script}\` | ${seconds.toFixed(1)}초 | ${status === 0 ? '통과' : '실패'} |`,
    ),
    '',
  ].join('\n')
  console.log(`\n${lines}`)
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines}\n`)
}

if (import.meta.main) {
  const { stages, passthrough } = parseArgs(process.argv.slice(2))
  let status = 0
  for (const [i, stage] of stages.entries()) {
    const commands: Command[] = STAGES[stage]
    for (const [j, { script, always }] of commands.entries()) {
      if (status !== 0 && !always) continue
      // `--` 뒤 인자는 마지막 단계의 첫 명령(test:e2e의 --shard 등)에만 넘김
      const args = i === stages.length - 1 && j === 0 ? passthrough : []
      const result = run(script, args)
      if (status === 0) status = result
    }
    if (status !== 0) break
  }
  report()
  process.exit(status)
}
