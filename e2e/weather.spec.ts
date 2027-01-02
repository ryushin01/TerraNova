// 날씨 지구본(/weather) E2E입니다. 배포 때 받은 예보가 있으면 그것으로, 없으면(CI) 저장소의 표본 예보로 돕니다.
// PC와 휴대폰에서 흐름·넘침·접근성(axe)·키보드·공유 주소·3D 없음·자료 없음을 봅니다. 밖으로 나가는 요청이 없는지도 함께 확인합니다.

import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SLOW = { timeout: 60_000 }

async function expectAccessible(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(WCAG)
    // 지구본의 그림(캔버스) 위에 얹힌 이름표는 장식이라 낭독기에서 감춰 둠
    .exclude('canvas')
    .analyze()
  expect(
    results.violations.map(
      (v) => `${label} ${v.id}: ${v.nodes.map((node) => node.target).join()}`,
    ),
  ).toEqual([])
}

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

/** 밖으로 나가는 요청과 페이지 오류를 모음 */
async function watch(page: Page) {
  const outside: string[] = []
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.context().route('**/*', (route) => {
    const { hostname } = new URL(route.request().url())
    if (hostname === 'localhost') return route.continue()
    outside.push(route.request().url())
    return route.abort()
  })
  return { outside, errors }
}

async function open(page: Page, query = '') {
  await page.goto(`/weather${query}`)
  await expect(page.getByRole('slider', { name: '예보 시각' })).toBeVisible(
    SLOW,
  )
}

test.describe.configure({ timeout: 180_000 })
test.use({ serviceWorkers: 'block' })

for (const [name, viewport] of [
  ['PC', { width: 1440, height: 900 }],
  ['휴대폰', { width: 390, height: 844 }],
] as const)
  test(`${name}: 층을 고르고 도시를 찾아 예보·바다·모델·공기를 본다`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    const { outside, errors } = await watch(page)
    await open(page)
    expect(await overflow(page)).toBeLessThanOrEqual(0)
    await expectAccessible(page, '첫 화면')

    await page.getByRole('button', { name: '층 고르기' }).click()
    const layers = page.getByRole('region', { name: '층 고르기' })
    for (const tab of ['장면', '날씨', '지금', '바다', '높은 하늘', '그리기']) {
      await layers.getByRole('tab', { name: tab }).click()
      expect(await overflow(page), tab).toBeLessThanOrEqual(0)
      await expectAccessible(page, `층 ${tab}`)
    }
    await layers.getByRole('tab', { name: '날씨' }).click()
    await layers.getByRole('button', { name: '바람', exact: true }).click()
    await layers.getByRole('button', { name: '층 닫기' }).click()
    await expect(page.getByRole('radio', { name: '바람' })).toBeChecked()

    const box = page.getByRole('combobox', { name: '도시 찾기' })
    await box.click()
    // 한글은 앞 글자만으로도
    await box.fill('부')
    await expect(page.getByRole('option').first()).toBeVisible()
    await box.fill('부산')
    await box.press('Enter')
    const panel = page.getByRole('complementary', { name: '부산' })
    await expect(panel.getByRole('tab', { name: '예보' })).toBeVisible(SLOW)
    for (const tab of ['예보', '바다', '모델 비교', '공기']) {
      await panel.getByRole('tab', { name: tab }).click()
      expect(await overflow(page), tab).toBeLessThanOrEqual(0)
      // 탭 줄을 위로 붙일 때 창 안만 밀리고 윗줄은 그대로여야 함
      expect((await box.boundingBox())?.y, tab).toBeGreaterThan(12)
      await expectAccessible(page, `자리 ${tab}`)
    }
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)

    await page.getByRole('button', { name: '평면 격자 지도' }).click()
    await expect(
      page.getByText('칸을 누르거나 도시를 찾아 보세요'),
    ).toBeVisible(SLOW)
    expect(await overflow(page)).toBeLessThanOrEqual(0)
    await expectAccessible(page, '평면 지도')
    expect(outside).toEqual([])
    expect(errors).toEqual([])
  })

test('휴대폰: 자리 창은 손잡이를 끌거나 눌러 높이를 바꾸고, 끌어내리면 닫힌다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  // 휴대폰에서는 자리 창이 아래 막대 자리에 올라옴
  await page.goto('/weather?at=35.18,129.08')
  const panel = page.getByRole('complementary', { name: '부산' })
  await expect(panel.getByRole('tab', { name: '예보' })).toBeVisible(SLOW)
  const height = async () => (await panel.boundingBox())?.height ?? 0
  await panel.getByRole('button', { name: '창 크게' }).click()
  // 다 커진 뒤(화면의 90%)에 손잡이를 잡음. 움직이는 동안 재면 자리가 어긋남
  await expect.poll(height).toBeGreaterThan(844 * 0.89)
  const grip = await panel
    .getByRole('button', { name: '창 작게' })
    .boundingBox()
  if (!grip) throw new Error('손잡이가 없음')
  await page.mouse.move(grip.x + grip.width / 2, grip.y + 10)
  await page.mouse.down()
  await page.mouse.move(195, 760, { steps: 8 })
  await page.mouse.up()
  await expect(panel).toHaveCount(0)
})

test('휴대폰: 화면 키보드가 올라와도 찾은 목록이 그 위에서 끝난다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  const box = page.getByRole('combobox', { name: '도시 찾기' })
  await box.click()
  await box.fill('산')
  await expect(page.getByRole('option').nth(5)).toBeVisible()
  // 화면 키보드는 흉내 낼 수 없어, 키보드가 하는 일(보이는 높이를 줄이고 resize를 알림)을 대신함
  await page.evaluate(() => {
    const view = window.visualViewport
    if (!view) return
    Object.defineProperty(view, 'height', { value: 480, configurable: true })
    view.dispatchEvent(new Event('resize'))
  })
  await expect
    .poll(async () => {
      const list = await page
        .getByRole('listbox', { name: '찾은 곳' })
        .locator('..')
        .boundingBox()
      return list ? list.y + list.height : Infinity
    })
    .toBeLessThanOrEqual(480)
})

test('공유 주소가 자리·층·시각을 되살리고, 새로 복사한 주소에도 담긴다', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await open(page, '?at=35.18,129.08&layer=wave&over=rain')
  await expect(page.getByRole('complementary', { name: '부산' })).toBeVisible(
    SLOW,
  )
  await expect(page.getByRole('radio', { name: '파도 높이' })).toBeChecked()
  await page.getByRole('button', { name: '이 화면 공유' }).click()
  await page.getByRole('button', { name: '주소 복사' }).click()
  await expect(page.getByText('주소를 복사했습니다')).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toMatch(/at=35\.1\d\d,129\.0\d\d&layer=wave&over=rain&time=/)
})

test('예보 모델을 고르면 그 모델의 그림으로 바뀌고, 없는 모델이면 알리고 ECMWF로 돌아온다', async ({
  page,
}) => {
  // 표본 예보에는 다른 모델이 없으므로 ECMWF의 그림을 GFS의 것으로 내줌. ICON은 없음
  let images = 0
  await page.route(/\/weather\/(?:data|sample)\/gfs\//, async (route) => {
    const url = route.request().url().replace('/gfs/', '/')
    if (url.endsWith('.webp')) images++
    await route.fulfill({ response: await route.fetch({ url }) })
  })
  await page.route(/\/weather\/(?:data|sample)\/icon\//, (route) =>
    route.fulfill({ status: 404 }),
  )
  await open(page, '?layer=rain&model=gfs')
  const time = page.getByRole('region', { name: '예보 시각' })
  await expect(time).toContainText('NOAA GFS', SLOW)
  await expect.poll(() => images, SLOW).toBeGreaterThan(0)

  await page.getByRole('button', { name: '층 고르기' }).click()
  const layers = page.getByRole('region', { name: '층 고르기' })
  await layers.getByRole('tab', { name: '날씨' }).click()
  const models = layers.getByRole('group', { name: '예보 모델' })
  await expect(models.getByRole('button', { name: 'GFS' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await models.getByRole('button', { name: 'ICON' }).click()
  await expect(
    page.getByText(/DWD ICON 자료를 지금은 받지 못했습니다/),
  ).toBeVisible(SLOW)
  await expect(time).toContainText('ECMWF IFS')
  await expect(models.getByRole('button', { name: 'ECMWF' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

for (const [name, viewport] of [
  ['PC', { width: 1440, height: 900 }],
  ['휴대폰', { width: 390, height: 844 }],
] as const)
  test(`${name}: 우주에서 이어진 구조 미션에서 바다를 골라 귀환선을 내린다`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    const { outside, errors } = await watch(page)
    // 휴대폰에서는 미션 창이 시간 막대 자리에 올라오므로 창이 뜨기를 기다림
    await page.goto('/weather?mission=rescue&run=moon.slow.60.20')
    const mission = page.getByRole('region', { name: '귀환선 구조' })
    await expect(mission).toBeVisible(SLOW)
    await expectAccessible(page, '미션')
    // 부산 앞바다는 표본에 든 자리
    const box = page.getByRole('combobox', { name: '도시 찾기' })
    await box.fill('부산')
    await box.press('Enter')
    const go = mission.getByRole('button', { name: '여기에 내리기' })
    await expect(go).toBeEnabled(SLOW)
    expect(await overflow(page)).toBeLessThanOrEqual(0)
    await expectAccessible(page, '미션 자리')
    await go.click()
    const result = page.getByRole('dialog')
    await expect(result).toBeVisible(SLOW)
    await expectAccessible(page, '미션 결과')
    await page.keyboard.press('Escape')
    await expect(result).toHaveCount(0)
    await mission.getByRole('button', { name: '미션 그만두기' }).click()
    await expect(mission).toHaveCount(0)
    expect(outside).toEqual([])
    expect(errors).toEqual([])
  })

test('휴대폰: 폭풍 미션에서 도시 네 곳에 경보를 내고 하늘을 본다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { errors } = await watch(page)
  await page.goto('/weather?mission=storm&run=strong.k9.21.20')
  const mission = page.getByRole('region', { name: '태양 폭풍 추적' })
  await expect(mission).toBeVisible(SLOW)
  for (const name of ['스톡홀름', '시카고', '호바트', '몬트리올'])
    await mission.getByRole('button', { name }).click()
  await expectAccessible(page, '폭풍 미션')
  const box = page.getByRole('combobox', { name: '도시 찾기' })
  await box.fill('부산')
  await box.press('Enter')
  const send = mission.getByRole('button', { name: '경보를 보내고 하늘 보기' })
  await expect(send).toBeEnabled(SLOW)
  // 읽은 값까지 창이 저절로 내려가 있어야 함
  await expect(mission.getByText('자기 위도')).toBeInViewport()
  expect(await overflow(page)).toBeLessThanOrEqual(0)
  await send.click()
  const result = page.getByRole('dialog')
  await result.getByText('왜 그 도시가 위험할까요?').click()
  await expectAccessible(page, '폭풍 미션 결과')
  expect(errors).toEqual([])
})

test('보이저 미션에서 발사할 때를 정해 쏘아 올리면 우주 지도로 이어진다', async ({
  page,
}) => {
  await page.route('**/Original_Universe/cosmos/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<title>우주 지도</title>',
    }),
  )
  await page.goto('/weather?mission=voyager&run=start.launch.24.0')
  const mission = page.getByRole('region', { name: '보이저의 길' })
  await expect(mission.getByText('번개 가능성')).toBeVisible(SLOW)
  await expectAccessible(page, '보이저 미션')
  // 밤에는 창이 닫혀 있으므로 쏠 수 있는 때까지 시각을 옮김
  const when = mission.getByRole('slider', { name: '발사 시각(현지)' })
  const launch = mission.getByRole('button', { name: '발사', exact: true })
  for (let i = 0; i < 40 && !(await launch.isVisible()); i++)
    await when.press('ArrowRight')
  await launch.click()
  await page.waitForURL(/mission=voyager&run=launch\.\d+$/)
})

test('키보드만으로 시각을 옮기고 지구본을 돌려 자리를 연다', async ({
  page,
}) => {
  await open(page)
  const slider = page.getByRole('slider', { name: '예보 시각' })
  await slider.press('Home')
  await expect(slider).toHaveAttribute('aria-valuenow', '0')
  await slider.press('PageUp')
  await expect(slider).toHaveAttribute('aria-valuenow', '24')
  const globe = page.getByRole('group', { name: /^날씨 지구본\./ })
  await globe.press('ArrowLeft')
  await globe.press('Enter')
  await expect(page.getByRole('complementary')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('complementary')).toHaveCount(0)
})

test('예보를 받지 못하면 까닭을 알리고, 다시 시도하면 열린다', async ({
  page,
}) => {
  await page.route('**/weather/*/meta.json', (route) => route.abort())
  await page.goto('/weather')
  await expect(page.getByRole('alert')).toContainText(
    '예보 자료를 받지 못했습니다',
    SLOW,
  )
  await expectAccessible(page, '자료 없음')
  await page.unroute('**/weather/*/meta.json')
  await page.getByRole('button', { name: '다시 시도' }).click()
  await expect(page.getByRole('slider', { name: '예보 시각' })).toBeVisible(
    SLOW,
  )
})

test('움직임 줄이기면 지구가 저절로 돌지 않고 찾은 곳으로 바로 간다', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, '?at=51.51,-0.13')
  await expect(page.getByRole('complementary', { name: '런던' })).toBeVisible(
    SLOW,
  )
})

test('시뮬레이터에서 날씨 지구본으로, 다시 시뮬레이터로 오간다', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('link', { name: '날씨 지구본' }).click()
  await expect(
    page.getByRole('heading', { level: 1, name: '날씨 지구본' }),
  ).toBeAttached(SLOW)
  await page.getByRole('link', { name: '재해 시뮬레이터' }).first().click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/TerraNova/)
})

test('우주 지도로 떠나고, 닿지 않으면 머물며, 우주에서 돌아오면 주소를 정리한다', async ({
  page,
}) => {
  const COSMOS = '**/Original_Universe/cosmos/**'
  let reachable = false
  await page.route(COSMOS, (route) =>
    route.fulfill({
      status: reachable ? 200 : 404,
      contentType: 'text/html',
      body: '<title>우주 지도</title>',
    }),
  )
  await open(page, '?from=cosmos')
  expect(new URL(page.url()).search).not.toContain('from')

  const leave = page.getByRole('button', { name: /지구를 떠납니다/ })
  await leave.click()
  await expect(
    page.getByText('지금은 우주 지도에 닿을 수 없어 지구에 머뭅니다.'),
  ).toBeVisible()

  reachable = true
  await leave.click()
  await page.waitForURL(/\/Original_Universe\/cosmos\/\?from=earth$/)
})
