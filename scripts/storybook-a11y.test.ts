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
