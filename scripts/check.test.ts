import { STAGES, parseArgs } from './check'

describe('check 스크립트 인자', () => {
  it('단계를 주지 않으면 CI와 같은 순서로 모든 단계를 돈다', () => {
    expect(parseArgs([])).toEqual({
      stages: ['static', 'test', 'build', 'e2e', 'lighthouse'],
      passthrough: [],
    })
  })

  it('고른 단계만 돌고, -- 뒤 인자는 따로 넘긴다', () => {
    expect(parseArgs(['e2e', '--', '--shard=1/3'])).toEqual({
      stages: ['e2e'],
      passthrough: ['--shard=1/3'],
    })
  })

  it('-로 시작하는 인자도 넘긴다 (pnpm이 --를 빼고 넘겨도)', () => {
    expect(parseArgs(['e2e', '--shard=2/3'])).toEqual({
      stages: ['e2e'],
      passthrough: ['--shard=2/3'],
    })
  })

  it('경로 인자(테스트 파일)도 넘긴다', () => {
    expect(parseArgs(['e2e', 'e2e/simulator.spec.ts', '--shard=1/2'])).toEqual({
      stages: ['e2e'],
      passthrough: ['e2e/simulator.spec.ts', '--shard=1/2'],
    })
  })

  it('모르는 단계는 거부한다', () => {
    expect(() => parseArgs(['deploy'])).toThrow(/모르는 단계: deploy/)
  })

  it('정적 검사·커버리지·빌드·예산·E2E·Lighthouse를 모두 담는다', () => {
    const scripts = Object.values(STAGES).flatMap((commands) =>
      commands.map((command) => command.script),
    )
    expect(scripts).toEqual([
      'lint',
      'lint:css',
      'lint:fsd',
      'format:check',
      'typecheck',
      'test:coverage',
      'coverage:summary',
      'build:all',
      'size',
      'test:e2e',
      'lighthouse',
    ])
  })
})
