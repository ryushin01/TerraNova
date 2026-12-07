// 셰이더(GLSL) 문자열 안의 주석과 들여쓰기를 빌드할 때 지우는 Vite 플러그인입니다.
//
// 셰이더는 자바스크립트 템플릿 문자열(`/* glsl */ \`...\``)로 적혀 있어서, 그 안의 // 주석은 자바스크립트 주석이 아니라
// "글자"입니다. 그래서 코드를 줄이는 도구(minifier)가 지우지 못하고 3D 묶음에 그대로 실립니다(설명용 한글 주석까지).
// 이 플러그인은 `/* glsl */` 꼬리표가 붙은 템플릿 문자열만 골라, 그 안의 // 주석·줄 앞 공백·빈 줄을 지웁니다.
// GPU가 받는 프로그램의 뜻은 같습니다(주석과 공백은 GLSL 컴파일러도 무시함). ${...}로 끼워 넣는 자바스크립트는 건드리지 않습니다.
// 글꼴 스크립트(build-fonts.mjs)도 같은 함수로 주석을 빼고 글자를 세어, 셰이더 설명의 한글이 화면 글꼴에 들어가지 않게 합니다.
import type { Plugin } from 'vite'

/** GLSL 조각 하나에서 // 주석(줄 끝까지), 줄 앞뒤 공백, 빈 줄을 지웁니다. 줄바꿈은 남깁니다(#define 같은 전처리 줄은 줄 단위라서) */
export function stripGlslComments(text: string): string {
  return text
    .split('\n')
    .map((line) => line.replace(/\/\/.*$/, '').trim())
    .filter((line) => line !== '')
    .join('\n')
}

const TAG = '/* glsl */'

/**
 * 코드에서 `/* glsl *\/` 바로 뒤의 템플릿 문자열을 찾아 stripGlslComments를 적용합니다.
 * ${...}(끼워 넣는 자바스크립트)는 잠시 자리표(\u0000번호\u0000)로 바꿔 두었다가 되돌립니다.
 * 그래서 `#define N ${count}`처럼 줄 가운데 끼운 값도 같은 줄에 그대로 남습니다.
 * ${...}의 끝은 중괄호 깊이를 세어 찾습니다(안에 객체 { }가 있어도 됨)
 */
export function minifyGlslTemplates(code: string): string {
  let out = ''
  let index = 0
  for (;;) {
    const tag = code.indexOf(TAG, index)
    if (tag < 0) break
    const tick = code.indexOf('`', tag + TAG.length)
    // 꼬리표와 백틱 사이에는 공백만 있어야 함(다른 코드가 끼어 있으면 그 꼬리표는 건너뜀)
    if (tick < 0 || code.slice(tag + TAG.length, tick).trim() !== '') {
      out += code.slice(index, tag + TAG.length)
      index = tag + TAG.length
      continue
    }
    const holes: string[] = []
    let body = ''
    let i = tick + 1
    // 템플릿 끝(이스케이프되지 않은 백틱)까지 한 글자씩 읽음
    while (i < code.length && code[i] !== '`') {
      if (code[i] === '\\') {
        body += code.slice(i, i + 2)
        i += 2
      } else if (code[i] === '$' && code[i + 1] === '{') {
        const start = i
        let depth = 1
        i += 2
        while (depth > 0 && i < code.length) {
          if (code[i] === '{') depth++
          else if (code[i] === '}') depth--
          i++
        }
        body += `\u0000${holes.length}\u0000`
        holes.push(code.slice(start, i))
      } else {
        body += code[i]
        i++
      }
    }
    const stripped = stripGlslComments(body).replace(
      /\u0000(\d+)\u0000/g,
      (_, n: string) => holes[Number(n)],
    )
    out += code.slice(index, tick + 1) + '\n' + stripped + '\n'
    index = i
  }
  return out + code.slice(index)
}

/** `/* glsl *\/` 꼬리표가 있는 소스 파일만 바꿉니다. 개발 서버에서는 원래 그대로 둡니다(오류 줄 번호가 맞게) */
export function glslMinify(): Plugin {
  return {
    name: 'terranova-glsl-minify',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      // 이 저장소의 소스만(node_modules의 라이브러리 셰이더는 건드리지 않음)
      if (id.includes('/node_modules/') || !/\/src\/.*\.[jt]sx?$/.test(id))
        return null
      if (!code.includes(TAG)) return null
      return { code: minifyGlslTemplates(code), map: null }
    },
  }
}
