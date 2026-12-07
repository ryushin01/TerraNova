// Vitest 설정입니다. 테스트를 두 묶음(project)으로 나눠 돌립니다.
// - unit: jsdom(가짜 브라우저)에서 도는 단위·컴포넌트 테스트. 빠릅니다.
// - storybook: 모든 스토리를 진짜 Chromium에서 그려 보고 접근성 검사까지 하는 테스트. 실제 WebGL과 배치를 봅니다.
// 커버리지(테스트가 코드의 몇 %를 실행했는지)는 둘을 합쳐 재고, 기준선 아래로 내려가면 실패합니다.

import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin'
import { playwright } from '@vitest/browser-playwright'

const esm = (path: string) =>
  fileURLToPath(new URL(`./node_modules/${path}`, import.meta.url))

/** 로직 계층(재해 모델·해수면·쓰나미 계산, 운항 우회 규칙, 외부 입력 파서)이 지킬 커버리지 */
const LOGIC = { lines: 80, statements: 80, functions: 80, branches: 80 }

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    /*
     * 커버리지 (pnpm test:coverage, CI)
     * - 단위(jsdom)와 스토리(브라우저 모드, Chromium)를 한 번에 돌려 합친 V8 커버리지
     * - 로직 계층은 80%, 전체는 기준선(측정한 값) 아래로 내려가면 실패. 오르면 기준선도 올립니다
     */
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/**/*.stories.{ts,tsx}',
        'src/routeTree.gen.ts',
      ],
      reporter: ['text-summary', 'json-summary', 'html'],
      reportsDirectory: 'coverage',
      thresholds: {
        // 전체 기준선: 1.8.2에서 CI로 다섯 번 잰 합친 값(줄 94.88·문장 94.09~94.11·함수 94.79·분기 83.93~84.02%).
        // 스토리의 시점에 따라 문장·분기 한두 개가 실행되거나 안 되므로 그 흔들림(약 0.1%)만큼 내려 둠
        lines: 94.8,
        statements: 94.0,
        functions: 94.7,
        branches: 83.8,
        'src/pages/simulator/model/world/**': LOGIC,
        'src/pages/simulator/model/traffic/**': LOGIC,
        'src/pages/simulator/model/today/**': LOGIC,
      },
    },
    projects: [
      /*
       * 단위·컴포넌트 테스트 (pnpm test)
       * - jsdom 환경. 3D 장면은 @react-three/test-renderer로 WebGL 없이 검사합니다.
       */
      {
        extends: true,
        plugins: [viteReact()],
        resolve: {
          // R3F·test-renderer는 exports 없이 main이 CommonJS판이라, 그대로 두면 테스트에서
          // CommonJS판 three.js가 따로 올라와 앱과 다르게 동작할 수 있음 → ESM판 파일로 직접 연결
          alias: {
            '@react-three/fiber': esm(
              '@react-three/fiber/dist/react-three-fiber.esm.js',
            ),
            '@react-three/drei': esm('@react-three/drei/index.js'),
            '@react-three/test-renderer': esm(
              '@react-three/test-renderer/dist/react-three-test-renderer.esm.js',
            ),
          },
        },
        test: {
          name: 'unit',
          environment: 'jsdom',
          // 파일마다 VM 컨텍스트를 새로 만들어(모듈·스토어 상태는 파일끼리 격리) jsdom 준비 비용을 줄임.
          // 측정(같은 기계에서 번갈아 세 쌍, 중앙값): 단위 테스트 전체 32.7초 → 12.3초.
          // isolate: false는 더 빠르지만 파일끼리 스토어·저장소 상태가 섞여 순서를 바꾸면 실패함
          pool: 'vmThreads',
          globals: true,
          setupFiles: ['./vitest.setup.ts'],
          // scripts/의 빌드 도구(서비스 워커 버전 등)도 함께
          include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
          // 위 패키지들이 서로 ESM판을 쓰도록 Vite가 직접 처리
          server: { deps: { inline: [/@react-three\//] } },
        },
      },
      /*
       * 스토리 테스트 (pnpm test:storybook, CI)
       * - 모든 스토리를 실제 Chromium에서 렌더링하고 접근성 검사(axe)를 실행합니다.
       * - GPU가 없는 CI에서도 3D 스토리가 그려지도록 소프트웨어 WebGL(SwiftShader)을 씁니다.
       */
      {
        extends: true,
        plugins: [
          tailwindcss(),
          viteReact(),
          storybookTest({ configDir: '.storybook' }),
        ],
        test: {
          name: 'storybook',
          // 3D 스토리 파일이 한 GPU 프로세스(SwiftShader)를 나눠 쓰면 서로 크게 느려지므로 차례로 실행하고,
          // 셰이더 컴파일이 느린 CI에 맞춰 제한 시간을 넉넉히 둠
          fileParallelism: false,
          testTimeout: 60_000,
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({
              launchOptions: {
                args: [
                  '--use-angle=swiftshader',
                  '--enable-unsafe-swiftshader',
                  '--ignore-gpu-blocklist',
                ],
              },
            }),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
})
