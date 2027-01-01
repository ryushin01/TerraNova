// 오프라인 E2E 테스트입니다. "인터넷이 끊겨도 화면이 비거나 깨지지 않는다"는 이 프로젝트의 약속을 지킵니다.
// 새 화면이나 상태를 더하면 이 파일에도 더해야 합니다(AGENTS.md).
// 방법: context.route로 localhost 밖의 요청을 모두 끊고(끊긴 주소를 모아 "외부 요청 0건"도 확인), 화면마다 내용이 뜨는지와 axe를 봅니다.

import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import type { BrowserContext, Page } from '@playwright/test'

/**
 * 외부가 끊겨도 화면이 비거나 깨지지 않는지.
 * 1. 첫 방문: 서비스 워커를 막고 localhost 밖 요청을 모두 끊은 채 모든 화면·장면·상태가 내용과 함께 뜨는지
 * 2. 설치 뒤 다시 방문: 서비스 워커가 맡은 뒤 네트워크를 완전히 끊고(setOffline) 다시 열어도 그대로인지
 * 화면마다 axe(WCAG 2.2 AA)도 함께 검사합니다.
 */

/** 3D 전에 먼저 보여 주는 지구 정지 이미지 */
const POSTER = 'img[srcset*="earth-600"]'
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

/** localhost 밖 요청을 모두 끊고, 끊은 주소를 모음 */
async function blockExternal(context: BrowserContext) {
  const blocked: string[] = []
  await context.route('**/*', (route) => {
    const { hostname } = new URL(route.request().url())
    if (hostname === 'localhost' || hostname === '127.0.0.1')
      return route.continue()
    blocked.push(route.request().url())
    return route.abort('internetdisconnected')
  })
  return blocked
}

/** 페이지 오류를 모음 */
function collectErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

async function expectAccessible(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze()
  expect(
    results.violations.map((v) => `${label} ${v.id}: ${v.nodes.length}`),
  ).toEqual([])
}

/**
 * 움직여 3D 지구를 깨우고, 지구가 보여 정지 이미지가 사라질 때까지.
 * GPU 없는 CI(SwiftShader)에서는 셰이더 컴파일이 오래 걸리므로 넉넉히 기다림
 */
async function showGlobe(page: Page) {
  await page.mouse.move(200, 200)
  await page.mouse.move(220, 220)
  await expect(page.locator('canvas')).toBeVisible({ timeout: 60_000 })
  await expect(page.locator(POSTER)).toHaveCount(0, { timeout: 60_000 })
}

async function openTab(page: Page, name: string) {
  await page.getByRole('tab', { name }).click()
  const panel = page.getByRole('tabpanel', { name })
  await expect(panel).toBeVisible()
  return panel
}

test.describe('오프라인 첫 방문', () => {
  // 서비스 워커는 막아 모든 요청이 위 route를 거치게 함
  test.use({ serviceWorkers: 'block' })

  test('외부 요청을 모두 막아도 지구본·제어판·오늘의 지구·위성·군사가 동작하고 외부 요청이 없다', async ({
    page,
    context,
  }) => {
    test.setTimeout(90_000)
    const blocked = await blockExternal(context)
    const errors = collectErrors(page)
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      /TerraNova/,
    )
    await showGlobe(page)

    await openTab(page, '해수면')
    const today = await openTab(page, '오늘')
    await expect(today.getByText(/UTC 기준$/)).toBeVisible()
    // 사이트 안 자료를 받았으므로 대체 안내는 없음
    await expect(today.getByText(/^오프라인 자료로 표시 중/)).toHaveCount(0)

    const military = await openTab(page, '위성·군사')
    await military
      .getByRole('combobox', { name: '위성·편대·함대 고르기' })
      .selectOption('iss')
    await expect(
      military.getByRole('region', { name: '국제우주정거장(ISS)' }),
    ).toBeVisible()
    // 훈련 장면도 코드만으로 그려 오프라인에서 뜸
    await expect(
      military.getByRole('checkbox', { name: '태평양 연합 훈련' }),
    ).toBeChecked()
    await military
      .getByRole('combobox', { name: '위성·편대·함대 고르기' })
      .selectOption('ex-csg')
    await expect(
      military.getByRole('region', {
        name: '연합 항모 전단 (호위함 포함 7척)',
      }),
    ).toBeVisible()

    // 글꼴도 사이트 안 파일
    expect(
      await page.evaluate(() => document.fonts.check('16px Paperlogy', '지구')),
    ).toBe(true)
    expect(blocked).toEqual([])
    expect(errors).toEqual([])
  })

  test('재해 8종·구조물·배출 정책·미션·훈련 장면·오늘의 지구가 내용과 함께 뜨고, 화면마다 axe를 통과한다', async ({
    page,
    context,
  }) => {
    // 탭마다 사건을 일으키고 axe를 돌리므로 느린 CI(SwiftShader)에서도 끝나도록 넉넉히
    test.setTimeout(300_000)
    const blocked = await blockExternal(context)
    const errors = collectErrors(page)
    await page.goto('/')
    await showGlobe(page)

    // 시간 되감기(추이 아래): 재생 전에는 남은 시점이 없다는 안내
    const status = page.getByRole('complementary', { name: '지구 상태' })
    await status.getByText('시간 되감기').click()
    await expect(status).toContainText('아직 남은 시점이 없습니다')

    // 해수면 상승과 배출 정책(시나리오)
    const sea = await openTab(page, '해수면')
    await sea.getByRole('slider', { name: '해수면 (2020년 대비)' }).fill('4')
    await expect(page.getByRole('button', { name: /도쿄.*침수/ })).toBeVisible()
    await page.getByRole('radio', { name: /고배출/ }).check({ force: true })
    await expect(page.getByRole('radio', { name: /고배출/ })).toBeChecked()
    // 2100년 시나리오 비교(외부 자료 없이 계산): 펼치면 고른 시나리오에 "지금"이 붙은 표
    await sea.getByText('2100년 시나리오 비교').click()
    await expect(
      sea.getByRole('rowheader', { name: '고배출 지금' }),
    ).toBeVisible()
    await expectAccessible(page, '해수면')

    const volcano = await openTab(page, '화산')
    await volcano
      .getByRole('combobox', { name: '화산' })
      .selectOption('vesuvius')
    await volcano.getByRole('button', { name: '베수비오 분화 시키기' }).click()
    await expect(volcano.getByRole('status')).toContainText('베수비오 분화')
    await expectAccessible(page, '화산')

    const tsunami = await openTab(page, '쓰나미')
    await tsunami
      .getByRole('button', { name: '일본 해구 지진 일으키기' })
      .click()
    await expect(tsunami.getByRole('table')).toContainText('센다이')
    await expectAccessible(page, '쓰나미')

    const quake = await openTab(page, '지진')
    await quake.getByRole('combobox', { name: '단층' }).selectOption('yangsan')
    await quake.getByRole('button', { name: '양산 단층 지진 일으키기' }).click()
    await expect(
      quake.getByRole('region', { name: '최근 지진 피해' }),
    ).toContainText('경주')
    await expectAccessible(page, '지진')

    const asteroid = await openTab(page, '소행성')
    await asteroid
      .getByRole('combobox', { name: '충돌 지점' })
      .selectOption('north-atlantic')
    await asteroid
      .getByRole('button', { name: '북대서양에 충돌시키기' })
      .click()
    await expect(asteroid.getByRole('status')).toContainText('충돌 쓰나미')
    await expectAccessible(page, '소행성')

    const storm = await openTab(page, '태양 폭풍')
    await storm.getByRole('radio', { name: /캐링턴급/ }).check({ force: true })
    await storm.getByRole('button', { name: '태양 폭풍 일으키기' }).click()
    await expect(
      storm.getByRole('region', { name: '최근 태양 폭풍 피해' }),
    ).toContainText('레이캬비크')
    await expectAccessible(page, '태양 폭풍')

    const fire = await openTab(page, '산불·가뭄')
    await fire
      .getByRole('combobox', { name: '지역' })
      .selectOption('australia-se')
    await fire
      .getByRole('button', { name: '호주 남동부 가뭄 일으키기' })
      .click()
    await fire
      .getByRole('button', { name: '호주 남동부 산불 일으키기' })
      .click()
    await expect(
      fire.getByRole('region', { name: '산불' }).getByRole('status'),
    ).toContainText('가뭄으로 커짐')
    await expectAccessible(page, '산불·가뭄')

    const build = await openTab(page, '구조물')
    await build
      .getByRole('combobox', { name: '설치할 도시' })
      .selectOption('tokyo')
    await build.getByRole('checkbox', { name: /바로 완공/ }).check()
    await build.getByRole('button', { name: /해안 방조제 짓기/ }).click()
    await expect(build.getByRole('status')).toHaveText(
      /도쿄에 해안 방조제을\(를\) 완공했습니다/,
    )
    await expectAccessible(page, '구조물')

    const military = await openTab(page, '위성·군사')
    await expect(military.getByRole('list', { name: '훈련' })).toContainText(
      '대한민국 상공 공군 편대 비행',
    )
    await expectAccessible(page, '위성·군사')

    const today = await openTab(page, '오늘')
    await expect(today.getByText(/UTC 기준$/)).toBeVisible()
    await expect(today.getByRole('listitem').first()).toBeVisible()
    await expectAccessible(page, '오늘')

    // 사건 기록에 지금까지 일으킨 일이 남음
    await expect(
      page.getByRole('list', { name: '사건 기록' }).getByRole('listitem'),
    ).not.toHaveCount(0)

    // 미션 (시작하면 시뮬레이션을 처음 상태로 돌림)
    const aside = page.getByRole('complementary', { name: '지구 상태' })
    await aside.getByRole('button', { name: '2032년 소행성 막기 시작' }).click()
    await expect(aside.getByRole('region', { name: '미션' })).toContainText(
      '진행 중',
    )
    await expectAccessible(page, '미션')

    expect(blocked).toEqual([])
    expect(errors).toEqual([])
  })

  test('공유 링크·영어·모바일·없는 주소도 오프라인에서 내용과 함께 뜨고 axe를 통과한다', async ({
    page,
    context,
  }) => {
    test.setTimeout(240_000)
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const blocked = await blockExternal(context)
    const errors = collectErrors(page)
    await page.goto('/')
    await page.getByRole('slider', { name: '해수면 (2020년 대비)' }).fill('22')
    await page.getByRole('button', { name: '공유 링크 복사' }).click()
    const link = await page
      .getByRole('textbox', { name: '공유 링크' })
      .inputValue()
    expect(link).toContain('?s=')

    // 공유 링크: 정지 이미지 없이 바로 3D, 같은 시나리오.
    // 같은 탭에서 엶 (탭을 하나 더 열면 SwiftShader에서 두 번째 WebGL 컨텍스트를 만들지 못하는 일이 있음)
    await page.goto(link)
    await expect(page.locator('canvas')).toBeVisible({ timeout: 60_000 })
    await expect(
      page.getByRole('slider', { name: '해수면 (2020년 대비)' }),
    ).toHaveValue('22')
    await expect(
      page
        .getByRole('list', { name: '사건 기록' })
        .getByRole('listitem')
        .first(),
    ).toContainText('공유 링크의 시나리오를 불러왔습니다')
    await expectAccessible(page, '공유 링크')

    // 영어
    await page.getByRole('button', { name: 'English' }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(
      page.getByRole('heading', { name: 'Earth Control' }),
    ).toBeVisible()
    await page.getByRole('tab', { name: 'Today' }).click()
    await expect(
      page.getByRole('tabpanel', { name: 'Today' }).getByRole('listitem'),
    ).not.toHaveCount(0)
    await expectAccessible(page, 'English')
    await page.getByRole('button', { name: '한국어' }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko')

    // 없는 주소
    await page.goto('/no-such-page')
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: '페이지를 찾을 수 없습니다',
      }),
    ).toBeVisible()
    await expectAccessible(page, '404')

    // 모바일: 지구는 위에 고정, 아래 내비게이션
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await page
      .getByRole('navigation', { name: '화면 이동' })
      .getByRole('link', { name: '지구 상태' })
      .click()
    await expect(
      page.getByRole('heading', { name: '지구 상태' }),
    ).toBeInViewport()
    await expectAccessible(page, '모바일')

    expect(blocked).toEqual([])
    expect(errors).toEqual([])
  })

  test('오늘의 지구 자료 파일까지 받지 못하면 넣어 둔 스냅숏으로 보여 주고 상태로 알린다', async ({
    page,
    context,
  }) => {
    await blockExternal(context)
    await page.route('**/data/today.json', (route) =>
      route.abort('internetdisconnected'),
    )
    await page.goto('/')
    const today = await openTab(page, '오늘')
    await expect(
      today.getByRole('status').filter({ hasText: '오프라인 자료로 표시 중' }),
    ).toBeVisible()
    await expect(today.getByText(/UTC 기준$/)).toBeVisible()
    await expect(today.getByRole('listitem').first()).toBeVisible()
    await expectAccessible(page, '오늘 스냅숏')
  })

  test('자료 파일 대신 오류 페이지(HTML)가 오면 스냅숏으로 보여 주고, 지구에 표시해도 같은 자료를 쓴다', async ({
    page,
    context,
  }) => {
    await blockExternal(context)
    await page.route('**/data/today.json', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><title>Service Unavailable</title>',
      }),
    )
    await page.goto('/')
    await page.getByRole('button', { name: '오늘의 지구' }).click()
    await expect(
      page.getByText(/^오늘의 지구 · .+ UTC 기준 · 지난 7일 지진 \d+회/),
    ).toBeVisible()
    const today = await openTab(page, '오늘')
    await expect(
      today.getByRole('status').filter({ hasText: '오프라인 자료로 표시 중' }),
    ).toBeVisible()
    await expect(today.getByRole('listitem').first()).toBeVisible()
  })
})

test.describe('설치 뒤 다시 방문 (서비스 워커)', () => {
  test.use({ serviceWorkers: 'allow' })

  test('네트워크를 끊고 다시 열어도 첫 화면·3D 지구·재해·오늘의 지구·공유 링크·영어·없는 주소가 그대로 뜬다', async ({
    page,
    context,
  }) => {
    test.setTimeout(240_000)
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.goto('/')
    // 서비스 워커가 이 페이지를 맡을 때까지
    await expect
      .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), {
        timeout: 60_000,
      })
      .toBe(true)
    // 움직이지 않아도 미리 받기·자동으로 그린 지구 파일이 오프라인 캐시에 들어갈 때까지
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            const names = await caches.keys()
            const name = names.find((n) => n.startsWith('terranova-textures-'))
            if (!name) return 0
            return (await (await caches.open(name)).keys()).length
          }),
        { timeout: 60_000 },
      )
      .toBeGreaterThanOrEqual(16)

    // 공유 링크를 만들어 둠 (온라인일 때)
    await page.getByRole('slider', { name: '해수면 (2020년 대비)' }).fill('22')
    await page.getByRole('button', { name: '공유 링크 복사' }).click()
    const link = await page
      .getByRole('textbox', { name: '공유 링크' })
      .inputValue()
    // 브라우저로 피드를 열어도 첫 화면 캐시를 덮어쓰지 않아야 함
    await page.goto('/feed.xml')

    await context.setOffline(true)
    // 받지 못한 요청. 다른 주소로 옮기며 브라우저가 취소한 요청(받는 중이던 고도 패치 등)은 뺌
    const failed: string[] = []
    page.on('requestfailed', (r) => {
      const reason = r.failure()?.errorText ?? ''
      if (reason !== 'net::ERR_ABORTED') failed.push(`${r.url()} ${reason}`)
    })
    const errors = collectErrors(page)

    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      /TerraNova/,
    )
    await showGlobe(page)
    await expect(page.getByText(/^오프라인이라 3D 지구 자료를/)).toHaveCount(0)
    const volcano = await openTab(page, '화산')
    await volcano.getByRole('button', { name: /분화 시키기$/ }).click()
    await expect(volcano.getByRole('status')).toContainText('분화')
    const today = await openTab(page, '오늘')
    await expect(today.getByText(/UTC 기준$/)).toBeVisible()
    await expect(today.getByRole('listitem').first()).toBeVisible()
    await expectAccessible(page, '다시 방문')
    expect(
      await page.evaluate(() => document.fonts.check('16px Paperlogy', '지구')),
    ).toBe(true)

    // 공유 링크
    await page.goto(link)
    await expect(
      page.getByRole('slider', { name: '해수면 (2020년 대비)' }),
    ).toHaveValue('22')
    await expect(page.locator('canvas')).toBeVisible({ timeout: 30_000 })

    // 영어로 바꾸고 다시 열어도 유지
    await page.getByRole('button', { name: 'English' }).click()
    await page.reload()
    await expect(
      page.getByRole('heading', { name: 'Earth Status' }),
    ).toBeVisible()
    await page.getByRole('button', { name: '한국어' }).click()

    // 없는 주소: 첫 화면이 아니라 404 셸을 내줘 하이드레이션이 어긋나지 않음
    await page.goto('/no-such-page')
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: '페이지를 찾을 수 없습니다',
      }),
    ).toBeVisible()
    await page.getByRole('link', { name: '처음 화면으로' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      /TerraNova/,
    )

    expect(failed).toEqual([])

    // 날씨 지구본: 예보(약 200MB)는 넣어 두지 않으므로, 빈 화면 대신 까닭과 다시 시도 단추를 보임
    await page.goto('/weather')
    await expect(page.getByRole('alert')).toContainText(
      '예보 자료를 받지 못했습니다',
      { timeout: 30_000 },
    )
    await expect(page.getByRole('button', { name: '다시 시도' })).toBeVisible()
    await expectAccessible(page, '끊긴 날씨 지구본')

    expect(errors).toEqual([])
    await context.setOffline(false)
  })
})
