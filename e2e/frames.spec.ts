// 3D 지구의 프레임 간격을 재서 기록하는 테스트입니다(성능의 추이를 보려는 것. 통과·실패보다 기록이 목적).

import { appendFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

/**
 * 3D 장면 프레임 기록. GPU 없는 CI(SwiftShader)는 실제 기기보다 훨씬 느리고 실행마다 크게 흔들리므로
 * 기준을 걸지 않고 값만 남깁니다(테스트 주석, CI 실행 요약). 지구가 보이는지만 검사합니다.
 */
test('3D 지구가 보인 뒤 3초 동안의 프레임을 기록한다', async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000)
  const started = Date.now()
  await page.goto('/')
  await page.mouse.move(200, 200)
  await expect(page.locator('canvas')).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('img[srcset*="earth-600"]')).toHaveCount(0, {
    timeout: 60_000,
  })
  const readyMs = Date.now() - started

  // 자동 회전 중이라 매 프레임 다시 그림. 화면 프레임 간격을 3초 동안 잼
  const frames = await page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const gaps: number[] = []
        let last = performance.now()
        const end = last + 3000
        const tick = (now: number) => {
          gaps.push(now - last)
          last = now
          if (now < end) requestAnimationFrame(tick)
          else resolve(gaps)
        }
        requestAnimationFrame(tick)
      }),
  )
  expect(frames.length).toBeGreaterThan(0)
  const sorted = [...frames].sort((a, b) => a - b)
  const at = (q: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
  const total = frames.reduce((sum, gap) => sum + gap, 0)
  const fps = (frames.length / total) * 1000
  const record = {
    fps: fps.toFixed(1),
    p50: at(0.5).toFixed(1),
    p95: at(0.95).toFixed(1),
    readyMs,
  }
  testInfo.annotations.push({
    type: '3D 프레임',
    description: `평균 ${record.fps}fps · 간격 중앙값 ${record.p50}ms · 95% ${record.p95}ms · 3D가 보이기까지 ${readyMs}ms`,
  })
  console.log('3D 프레임', record)
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      [
        '### 3D 장면 프레임 (기록만, SwiftShader)',
        '',
        '| 평균 | 프레임 간격 중앙값 | 95% | 3D가 보이기까지 |',
        '| --: | --: | --: | --: |',
        `| ${record.fps}fps | ${record.p50}ms | ${record.p95}ms | ${readyMs}ms |`,
        '',
      ].join('\n') + '\n',
    )
})
