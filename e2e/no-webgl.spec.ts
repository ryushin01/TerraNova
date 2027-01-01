// WebGL을 쓸 수 없는 브라우저에서의 E2E 테스트입니다. 3D가 안 되어도 정지 이미지와 나머지 화면은 그대로 쓸 수 있어야 합니다(점진적 향상).

import { expect, test } from '@playwright/test'

// WebGL을 쓸 수 없는 브라우저 (브라우저 실행 옵션은 파일 단위로만 바꿀 수 있음)
test.use({ launchOptions: { args: ['--disable-3d-apis'] } })

test('정지 이미지를 두고 3D를 그릴 수 없는 이유를 알리며, 나머지 화면은 그대로 쓴다', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await page.getByRole('tab', { name: '화산' }).click()
  await expect(
    page.getByRole('status').filter({ hasText: 'WebGL을 쓸 수 없어' }),
  ).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('img[srcset*="earth-600"]')).toBeVisible()
  await expect(page.getByRole('tabpanel', { name: '화산' })).toBeVisible()
  expect(errors).toEqual([])
})

test('날씨 지구본은 3D 대신 안내를 띄우고, 도시를 찾으면 예보를 글로 보여 준다', async ({
  page,
}) => {
  await page.goto('/weather')
  await expect(page.getByText('3D를 그릴 수 없습니다')).toBeVisible({
    timeout: 30_000,
  })
  const box = page.getByRole('combobox', { name: '도시 찾기' })
  await box.click()
  await box.fill('서울')
  await box.press('Enter')
  await expect(
    page
      .getByRole('complementary', { name: '서울' })
      .getByRole('heading', { name: '열흘 예보' }),
  ).toBeVisible({ timeout: 30_000 })
})
