//  @ts-check
// ESLint 설정입니다(코드의 실수와 규칙 위반을 찾아 주는 도구).
// 기본은 TanStack의 설정이고, React 훅 규칙(react-hooks)과 접근성 규칙(jsx-a11y)을 더했습니다.
// 맨 위의 @ts-check는 이 자바스크립트 파일도 타입 검사를 받게 하는 표시입니다.
import { tanstackConfig } from '@tanstack/eslint-config'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'

export default [
  ...tanstackConfig,
  reactHooks.configs.flat.recommended,
  jsxA11y.flatConfigs.recommended,
  {
    rules: {
      'import/no-cycle': 'off',
      'import/order': 'off',
      'sort-imports': 'off',
      '@typescript-eslint/array-type': 'off',
      '@typescript-eslint/require-await': 'off',
      'pnpm/json-enforce-catalog': 'off',
      // R3F의 useFrame 안에서 three 객체를 직접 바꾸는 것은 의도된 사용법
      'react-hooks/immutability': 'off',
      // 키보드로 스크롤하려면 스크롤 영역(region)과 목록(ol)·조작 영역(group)에 초점이 가야 함
      'jsx-a11y/no-noninteractive-tabindex': [
        'error',
        { roles: ['tabpanel', 'region', 'group'], tags: ['ol'] },
      ],
    },
  },
  {
    ignores: [
      'eslint.config.js',
      'prettier.config.js',
      '.size-limit.js',
      'scripts/**',
      'public/**',
      'src/routeTree.gen.ts',
      '.output/**',
      'dist/**',
      'storybook-static/**',
      'playwright-report/**',
      'test-results/**',
      '.storybook/**',
    ],
  },
]
