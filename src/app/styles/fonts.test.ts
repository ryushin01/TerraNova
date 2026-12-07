// 테스트 파일입니다. 검사하는 주제: 한글 웹 폰트.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).

import { execFileSync } from 'node:child_process'

describe('한글 웹 폰트', () => {
  it('화면 글자 파일에 소스의 한글·기호가 모두 들어 있다 (빠졌으면 pnpm fonts)', () => {
    const output = execFileSync(
      'node',
      ['scripts/build-fonts.mjs', '--check'],
      {
        encoding: 'utf8',
      },
    )
    expect(output).toContain('OK')
  })
})
