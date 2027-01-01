// 날씨 지구본의 스토리입니다. 표본 예보(public/weather/sample/)나 받아 둔 예보로 실제 3D 지구까지 띄우고,
// 층·자리·시각·평면 지도를 차례로 눌러 봅니다. 시각은 보는 날마다 달라 시각 회귀에서는 뺍니다.

import type { Meta, StoryObj } from '@storybook/react-vite'
import { QueryClientProvider } from '@tanstack/react-query'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { queryClient } from '@/shared/api'
import { useLocale } from '@/shared/i18n'
import { set } from '../model/store'
import { WeatherPage } from './WeatherPage'

const meta = {
  title: 'pages/weather/WeatherPage',
  component: WeatherPage,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <QueryClientProvider client={queryClient}>
        <Story />
      </QueryClientProvider>
    ),
  ],
  beforeEach: () => {
    window.localStorage.clear()
    useLocale.setState({ locale: 'ko' })
    set({
      place: undefined,
      layer: 'temp',
      overlay: undefined,
      live: [],
      own: [],
      saved: [],
      flat: false,
      playing: false,
    })
  },
} satisfies Meta<typeof WeatherPage>
export default meta
type Story = StoryObj<typeof meta>

const SLOW = { timeout: 40_000 }

/** 예보를 받아 아래 막대가 뜰 때까지 */
async function ready(element: HTMLElement) {
  const canvas = within(element)
  await canvas.findByRole('slider', { name: '예보 시각' }, SLOW)
  return canvas
}

async function visit(canvas: ReturnType<typeof within>, name: string) {
  const box = canvas.getByRole('combobox', { name: '도시 찾기' })
  await userEvent.click(box)
  await userEvent.type(box, name)
  await userEvent.click(
    await canvas.findByRole('option', { name: new RegExp(`^${name}`) }),
  )
  return within(await canvas.findByRole('complementary', { name }, SLOW))
}

export const Layers: Story = {
  play: async ({ canvasElement }) => {
    const canvas = await ready(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: '층 고르기' }))
    const panel = within(canvas.getByRole('region', { name: '층 고르기' }))
    await userEvent.click(
      panel.getByRole('button', { name: /^살아 있는 지구/ }),
    )
    await expect(panel.getByRole('button', { name: '지진 끄기' })).toBeVisible()
    for (const [tab, layers] of [
      ['날씨', ['바람', '기압', '위성 사진']],
      ['바다', ['너울', '파도 높이']],
      ['높은 하늘', ['제트 기류', '안개와 시정', '500hPa 높이']],
    ] as const) {
      await userEvent.click(panel.getByRole('tab', { name: tab }))
      for (const layer of layers) {
        const button = panel.getByRole('button', { name: layer })
        await userEvent.click(button)
        await expect(button).toHaveAttribute('aria-pressed', 'true')
        await new Promise((done) => setTimeout(done, 250))
      }
    }
    await userEvent.click(panel.getByRole('tab', { name: '날씨' }))
    await userEvent.click(panel.getByRole('button', { name: '낮은 구름' }))
    await userEvent.click(
      panel.getByRole('switch', { name: /^모든 층에 바람/ }),
    )
    await userEvent.click(panel.getByRole('tab', { name: '지금' }))
    for (const name of [
      /^태풍/,
      /^오로라/,
      /^위성 NOAA|^위성 우주/,
      /^위성 구름/,
    ]) {
      const toggle = panel.queryByRole('switch', { name })
      if (toggle) await userEvent.click(toggle)
    }
    await userEvent.upload(
      panel.getByLabelText('층 올리기 →'),
      new File(['name,lat,lon\n내 자리,36,128\n'], '나들이.csv'),
    )
    await expect(
      await panel.findByRole('button', { name: '나들이 끄기' }),
    ).toBeVisible()
    await userEvent.upload(
      panel.getByLabelText('층 올리기 →'),
      new File(['빈 파일'], '빈.csv'),
    )
    await expect(await panel.findByRole('alert')).toBeVisible()
    await userEvent.click(panel.getByRole('tab', { name: '그리기' }))
    for (const name of ['자연', '어둡게', '실제처럼', '미국'])
      await userEvent.click(panel.getByRole('button', { name }))
    await userEvent.click(panel.getByRole('switch', { name: /^구름 덮기/ }))
    await userEvent.click(panel.getByRole('button', { name: '층 닫기' }))
  },
}

export const PlaceForecast: Story = {
  play: async ({ canvasElement }) => {
    const canvas = await ready(canvasElement)
    const panel = await visit(canvas, '부산')
    await panel.findByRole('tab', { name: '예보' }, SLOW)
    // 창이 나타나는 움직임이 끝나야 보이는 것으로 셈
    await waitFor(
      () =>
        expect(
          panel.getByRole('heading', { name: '평년과 견주면' }),
        ).toBeVisible(),
      SLOW,
    )
    await userEvent.click(panel.getByRole('button', { name: '한 해' }))
    for (const name of ['체감', '강수', '바람', '기압', '습도', '구름'])
      await userEvent.click(panel.getByRole('button', { name }))
    await userEvent.click(panel.getByRole('button', { name: '밤을 재생' }))
    await userEvent.click(panel.getByRole('tab', { name: '바다' }))
    await expect(
      await panel.findByRole('heading', { name: '물때' }, SLOW),
    ).toBeVisible()
    await userEvent.click(panel.getByRole('tab', { name: '모델 비교' }))
    await expect(
      panel.getByRole('columnheader', { name: 'ECMWF' }),
    ).toBeVisible()
    await userEvent.click(panel.getByRole('tab', { name: '공기' }))
    await expect(panel.getByText('제트 기류 (250hPa)')).toBeVisible()
    await userEvent.click(
      panel.getByRole('button', { name: '즐겨찾기에 두기' }),
    )
    await userEvent.click(panel.getByRole('button', { name: '닫기' }))
    await userEvent.click(canvas.getByRole('combobox', { name: '도시 찾기' }))
    await userEvent.click(canvas.getByRole('button', { name: '부산' }))
    await canvas.findByRole('complementary', { name: '부산' })
    await userEvent.keyboard('{Escape}')
    await waitFor(() =>
      expect(canvas.queryByRole('complementary')).not.toBeInTheDocument(),
    )
  },
}

export const FlatGrid: Story = {
  play: async ({ canvasElement }) => {
    const canvas = await ready(canvasElement)
    await userEvent.click(
      canvas.getByRole('button', { name: '평면 격자 지도' }),
    )
    await canvas.findByText('칸을 누르거나 도시를 찾아 보세요', {}, SLOW)
    for (const name of ['눈', '바람', '기온 변화']) {
      await userEvent.click(canvas.getByRole('button', { name }))
      await canvas.findByText('칸을 누르거나 도시를 찾아 보세요', {}, SLOW)
    }
    const map = canvas.getByRole('group', { name: /^앞으로 24시간/ })
    map.focus()
    await userEvent.keyboard('{ArrowLeft}{ArrowUp}+-{Enter}')
    await canvas.findByRole('complementary', {}, SLOW)
    await userEvent.keyboard('{Escape}')
    await userEvent.click(canvas.getByRole('button', { name: '지구본으로' }))
  },
}

export const TimeAndMenus: Story = {
  play: async ({ canvasElement }) => {
    const canvas = await ready(canvasElement)
    const slider = canvas.getByRole('slider', { name: '예보 시각' })
    slider.focus()
    await userEvent.keyboard('{Home}')
    await expect(slider).toHaveAttribute('aria-valuenow', '0')
    await userEvent.keyboard('{ArrowRight}{PageUp}')
    await expect(slider).toHaveAttribute('aria-valuenow', '27')
    await userEvent.click(canvas.getByRole('button', { name: '예보 재생' }))
    await userEvent.click(canvas.getByRole('button', { name: /재생 빠르기/ }))
    await waitFor(
      () => expect(slider).not.toHaveAttribute('aria-valuenow', '27'),
      SLOW,
    )
    await userEvent.click(canvas.getByRole('button', { name: '멈춤' }))
    await userEvent.click(canvas.getByRole('button', { name: '지금' }))
    await userEvent.click(canvas.getByRole('button', { name: '이 화면 공유' }))
    await expect(canvas.getByRole('link', { name: '이메일' })).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await userEvent.click(canvas.getByRole('button', { name: '둘러보기' }))
    await userEvent.click(canvas.getByRole('button', { name: '도쿄' }))
    await canvas.findByRole('complementary', { name: '도쿄' })
    await userEvent.keyboard('{Escape}')
    await userEvent.click(canvas.getByRole('button', { name: '화면 설정' }))
    await userEvent.click(canvas.getByRole('button', { name: 'English' }))
    await canvas.findByRole('button', { name: 'Display settings' })
    await userEvent.keyboard('{Escape}')
    const globe = canvas.getByRole('group', { name: /^Weather globe/ })
    globe.focus()
    await userEvent.keyboard('{ArrowLeft}{ArrowDown}+-{Enter}')
    await canvas.findByRole('complementary', {}, SLOW)
  },
}
