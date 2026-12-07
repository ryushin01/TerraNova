// check.ts의 테스트입니다. 검사하는 주제: check 스크립트 인자.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.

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
