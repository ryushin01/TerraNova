// 테스트 파일입니다. 검사하는 주제: Storybook 접근성 검사.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 순수 함수 검사: 입력을 주고 결과를 비교하기만 하면 되므로 화면도 브라우저도 필요 없습니다. 계산을 모델(순수 함수)로 떼어 둔 덕분입니다.

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** 접근성(axe) 위반이 스토리 테스트를 실패시키는 설정이 유지되는지 (pnpm test:storybook) */
describe('Storybook 접근성 검사', () => {
  it('미리보기 설정은 axe 위반을 오류로 본다', () => {
    const preview = readFileSync('.storybook/preview.tsx', 'utf8')
    expect(preview).toMatch(/a11y:\s*\{\s*test:\s*'error'\s*\}/)
  })

  it('어떤 스토리도 axe 검사를 끄거나 경고(todo)로 낮추지 않는다', () => {
    const stories = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.stories.tsx'))
      .map((file) => join('src', file))
    expect(stories.length).toBeGreaterThan(20)
    const loosened = stories.filter((file) =>
      /test:\s*'(todo|off)'|a11y:\s*\{[^}]*disable:\s*true/.test(
        readFileSync(file, 'utf8'),
      ),
    )
    expect(loosened).toEqual([])
  })
})
