// Steiger 설정입니다. Steiger는 FSD(Feature-Sliced Design) 구조 규칙을 검사합니다(pnpm lint:fsd):
// 위층이 아래층만 가져오는지, 슬라이스 밖에서 안쪽 파일을 직접 가져오지 않는지 등.

import { defineConfig } from 'steiger'
import fsd from '@feature-sliced/steiger-plugin'

export default defineConfig([
  ...fsd.configs.recommended,
  {
    // TanStack Router 파일 기반 라우트와 생성 파일은 FSD 밖
    ignores: ['./src/routes/**', './src/routeTree.gen.ts', './src/router.tsx'],
  },
])
