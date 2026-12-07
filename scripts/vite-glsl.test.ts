// 셰이더 문자열 주석 지우기(vite-glsl.ts)의 단위 테스트입니다. 지운 뒤에도 GLSL 줄과 끼워 넣은 자바스크립트가 그대로인지 봅니다.
import { minifyGlslTemplates, stripGlslComments } from './vite-glsl'

describe('stripGlslComments', () => {
  it('// 주석·줄 앞 공백·빈 줄을 지우고 코드 줄은 남깁니다', () => {
    expect(
      stripGlslComments(
        '\n// 설명\nuniform float uA; // 끝 주석\n\n  #define N 4\n  float x = 1.0;\n',
      ),
    ).toBe('uniform float uA;\n#define N 4\nfloat x = 1.0;')
  })
})

describe('minifyGlslTemplates', () => {
  it('glsl 꼬리표가 붙은 템플릿만 바꾸고 ${} 안은 그대로 둡니다', () => {
    const code = [
      'const a = /* glsl */ `',
      '// 한글 설명',
      '#define N ${count}',
      '  void main() { // 시작',
      '    x = ${f({ y: 1 })};',
      '  }',
      '`',
      'const b = `// 그대로`',
    ].join('\n')
    const out = minifyGlslTemplates(code)
    expect(out).not.toContain('한글 설명')
    expect(out).not.toContain('시작')
    expect(out).toContain('${count}')
    expect(out).toContain('${f({ y: 1 })}')
    expect(out).toContain('void main() {')
    expect(out).toContain('const b = `// 그대로`')
  })

  it('실제 셰이더 파일에서 주석 글자를 모두 지웁니다', async () => {
    const { readFile } = await import('node:fs/promises')
    const code = await readFile('src/pages/simulator/lib/shaders.ts', 'utf8')
    const out = minifyGlslTemplates(code)
    // 템플릿 밖의 자바스크립트 주석은 minifier가 지우므로, 백틱 안에 남은 한글만 셈
    const templates = out.match(/\/\* glsl \*\/ `[^`]*`/g) ?? []
    expect(templates.length).toBeGreaterThan(0)
    for (const template of templates) expect(template).not.toMatch(/[가-힣]/)
  })
})
