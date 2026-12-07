// coverage-summary.ts의 테스트입니다. 검사하는 주제: 커버리지 요약 표.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.

import { coverageTable } from './coverage-summary'
import type { CoverageSummary } from './coverage-summary'

const count = (covered: number, total: number) => ({ covered, total })
const entry = (covered: number, total: number) => ({
  lines: count(covered, total),
  statements: count(covered, total),
  functions: count(covered, total),
  branches: count(covered, total),
})

describe('커버리지 요약 표', () => {
  it('전체와 로직 계층 범위를 합쳐 퍼센트로 보여 준다', () => {
    const summary: CoverageSummary = {
      total: entry(90, 100),
      '/repo/src/pages/simulator/model/world/engine.ts': entry(8, 10),
      '/repo/src/pages/simulator/model/world/hazards.ts': entry(10, 10),
      '/repo/src/pages/simulator/model/traffic/routes.ts': entry(1, 4),
      '/repo/src/shared/lib/geo.ts': entry(0, 0),
    }
    const table = coverageTable(summary)
    expect(table).toContain('| **전체** | 90.0% | 90.0% | 90.0% | 90.0% |')
    // world 두 파일을 합침: 18/20
    expect(table).toContain(
      '| 재해 모델·해수면·쓰나미 (`model/world`) | 90.0% | 90.0% | 90.0% | 90.0% |',
    )
    expect(table).toContain('| 운항 우회 규칙 (`model/traffic`) | 25.0% |')
    // 셀 것이 없으면 -
    expect(table).toContain('| 공용 (`shared`) | - | - | - | - |')
    // 파일이 없는 범위는 줄을 만들지 않음
    expect(table).not.toContain('오늘의 지구 파서')
  })
})
