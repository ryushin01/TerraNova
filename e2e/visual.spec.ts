// 시각 회귀 테스트입니다: 화면을 찍어 저장해 둔 기준 이미지와 픽셀 단위로 비교합니다. 의도하지 않게 모양이 바뀐 것을 잡아냅니다.
// 글꼴 그리기가 운영 체제마다 조금씩 달라, 기준 이미지는 Linux CI에서 만든 것만 쓰고 다른 OS에서는 건너뜁니다.
// 화면을 일부러 바꿨으면 CI 실패 리포트의 실제 이미지(*-actual.png)를 기준 이미지로 커밋합니다.

import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * 시각 회귀: 주요 화면(데스크톱·모바일)과 Storybook 스토리를 기준 이미지와 비교합니다.
 * - 기준 이미지는 Linux CI 결과물(e2e/visual.spec.ts-snapshots/*-linux.png). 글자 래스터가 OS마다 달라 다른 OS에서는 건너뜀
 * - WebGL은 GPU 없는 CI에서 프레임이 흔들리므로, 앱 화면은 3D를 깨우기 전의 정적 첫 화면 이미지(정지 이미지)로 찍고
 *   혹시 있는 캔버스는 가림. 3D 장면 스토리는 시각 비교에서 빼고 스토리 테스트(렌더링·셰이더 컴파일·axe)가 봄
 * - 날짜가 화면에 나오므로 시계를 고정하고, 앱 화면은 시계를 멈춰 5초 뒤 3D가 저절로 뜨지 않게 함
 * 기준 이미지를 바꿔야 하면 CI 실패 리포트의 *-actual.png를 받아 같은 이름(-linux.png)으로 커밋합니다.
 */
test.skip(
  process.platform !== 'linux',
  '기준 이미지는 Linux CI 결과물로만 비교합니다',
)

// 같은 환경에서는 결과가 같으므로 재시도하지 않음 (재시도가 처음 쓴 기준 이미지와 비교해 통과하지 않게)
test.describe.configure({ retries: 0 })

// 서비스 워커는 막음: 설치하며 3D 묶음을 미리 캐시해 두었다가 돌려주면 page.route가 그 요청을 가로채지 못해,
// 아래 openStill이 3D 묶음을 붙잡아 두어도 캔버스가 끼어듦(CI에서 쓰나미 화면이 그랬음). 화면 비교에는 필요 없음
test.use({ serviceWorkers: 'block' })

const NOW = new Date('2026-11-20T03:00:00Z')

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
} as const

/** 시계를 고정·정지하고 페이지를 연 뒤 글꼴과 정지 이미지를 기다림 */
async function openStill(page: Page, path: string) {
  // 탭·버튼을 누르는 것도 3D를 깨우는 입력이라, 그대로 두면 3D 묶음을 받는 빠르기에 따라 크기가 정해지기 전의 캔버스(300×150)가
  // 화면 구석에 잡혀 결과가 흔들림. 3D 묶음 요청은 응답하지 않고 붙잡아 두어(끊으면 오류 화면이 뜸) 정지 화면만 찍음(서비스 워커를 막아야 걸림)
  await page.route(/\/assets\/GlobeCanvas-[^/]+\.js$/, () => undefined)
  await page.clock.install({ time: NOW })
  await page.clock.pauseAt(NOW.getTime() + 1000)
  await page.goto(path)
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await expect(page.locator('canvas')).toHaveCount(0)
}

/** 정지 이미지를 다 받아 그렸는지 */
async function posterDecoded(page: Page) {
  await expect
    .poll(() =>
      page
        .locator('img[srcset*="earth-600"]')
        .evaluate((img) =>
          img instanceof HTMLImageElement && img.complete
            ? img.naturalWidth
            : 0,
        ),
    )
    .toBeGreaterThan(0)
}

test.describe('시각 회귀 · 화면', () => {
  for (const [name, viewport] of Object.entries(VIEWPORTS)) {
    test(`첫 화면 (${name})`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openStill(page, '/')
      await posterDecoded(page)
      await expect(page).toHaveScreenshot(`home-${name}.png`, {
        mask: [page.locator('canvas')],
      })
    })

    test(`없는 주소 (${name})`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await openStill(page, '/no-such-page')
      await expect(
        page.getByRole('heading', {
          level: 1,
          name: '페이지를 찾을 수 없습니다',
        }),
      ).toBeVisible()
      await expect(page).toHaveScreenshot(`not-found-${name}.png`)
    })
  }

  test('영어 첫 화면 (desktop)', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop)
    await openStill(page, '/')
    await page.getByRole('button', { name: 'English' }).click()
    await expect(
      page.getByRole('heading', { name: 'Earth Control' }),
    ).toBeVisible()
    await posterDecoded(page)
    await expect(page).toHaveScreenshot('home-en-desktop.png', {
      mask: [page.locator('canvas')],
    })
  })

  test('쓰나미를 일으킨 뒤 도달 표 (desktop)', async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop)
    await openStill(page, '/')
    await page.getByRole('tab', { name: '쓰나미' }).click()
    const trigger = page.getByRole('button', {
      name: '일본 해구 지진 일으키기',
    })
    // 쓰나미 패널은 따로 받는 코드(lazy)이고, React는 "불러오는 중" 안내 직후 받은 패널을 타이머로 잠깐 늦춰 보여 줌.
    // 시계를 멈춰 두었으므로 조금씩(0.1초) 흘려 그 타이머를 풀어 줌. 모두 합쳐 3초까지만 흘리고,
    // 패널 코드를 받는 동안은 실제 시간으로 기다림
    for (let step = 0; step < 30 && !(await trigger.isVisible()); step++) {
      await page.clock.runFor(100)
      await page.waitForTimeout(300)
    }
    await expect(trigger).toBeVisible()
    await trigger.click()
    await expect(page.getByRole('table')).toContainText('센다이')
    await posterDecoded(page)
    await expect(page).toHaveScreenshot('tsunami-desktop.png', {
      mask: [page.locator('canvas')],
    })
  })
})

/** 3D 장면을 그리는 스토리 (GPU 없는 CI에서 프레임이 흔들려 시각 비교에서 뺌) */
const WEBGL_STORIES =
  /^pages-(weather-weatherpage|simulator-(globecanvas|globescene|globeviewport|planet|plumes|sitemarkers|structuremodels|traffic))--/

const STORYBOOK_INDEX = 'dist/client/storybook/index.json'

/** 빌드한 Storybook의 스토리 목록 (먼저 pnpm build:all) */
function storyIds(): string[] {
  if (!existsSync(STORYBOOK_INDEX)) return []
  const index: unknown = JSON.parse(readFileSync(STORYBOOK_INDEX, 'utf8'))
  if (typeof index !== 'object' || index === null || !('entries' in index))
    return []
  const { entries } = index
  if (typeof entries !== 'object' || entries === null) return []
  return Object.values(entries)
    .filter(
      (entry): entry is { id: string; type: string } =>
        typeof entry === 'object' &&
        entry !== null &&
        'id' in entry &&
        typeof entry.id === 'string' &&
        'type' in entry &&
        entry.type === 'story',
    )
    .map((entry) => entry.id)
    .filter((id) => !WEBGL_STORIES.test(id))
}

test.describe('시각 회귀 · Storybook', () => {
  const ids = storyIds()

  test('비교할 스토리가 있다 (Storybook을 함께 빌드)', () => {
    expect(ids.length).toBeGreaterThan(20)
  })

  for (const id of ids) {
    test(id, async ({ page }) => {
      // 스토리의 play는 타이머를 쓰므로 시계는 고정만 하고 흐르게 둠
      await page.clock.install({ time: NOW })
      await page.goto(`/storybook/iframe.html?id=${id}&viewMode=story`)
      const root = page.locator('#storybook-root')
      await expect(root.locator(':scope > *').first()).toBeVisible()
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      await expect(root).toHaveScreenshot(`story-${id}.png`, {
        mask: [page.locator('canvas')],
      })
    })
  }
})
