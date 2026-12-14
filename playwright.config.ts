import { defineConfig, devices } from '@playwright/test'

// 다른 서버와 겹치면 E2E_PORT로 빈 포트를 고릅니다(기본 4174)
const PORT = Number(process.env.E2E_PORT ?? 4174)

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  // 시각 회귀 기준 이미지는 Linux CI 결과물로만 만듦. CI에서는 없는 기준이 있으면 실패(none)하고,
  // 기준을 새로 만들 때만 UPDATE_SNAPSHOTS=missing으로 돌려 쓴 이미지(e2e/*-snapshots/)를 받아 커밋함
  updateSnapshots: process.env.CI
    ? process.env.UPDATE_SNAPSHOTS === 'missing'
      ? 'missing'
      : 'none'
    : 'missing',
  expect: {
    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide',
      // 같은 Linux·Chromium에서도 글자 가장자리 몇 픽셀은 달라질 수 있어 아주 조금만 허용
      maxDiffPixelRatio: 0.002,
    },
  },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    launchOptions: {
      // CI에는 GPU가 없으므로 소프트웨어 WebGL을 씀
      args: [
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
      ],
    },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // 프로덕션 빌드 결과를 띄워 검사 (먼저 pnpm build 필요)
  webServer: {
    command: `pnpm preview --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
  },
})
