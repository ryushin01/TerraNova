// 날씨 지구본의 스토리입니다. 표본 예보(public/weather/sample/)나 받아 둔 예보로 실제 3D 지구까지 띄우고,
// 층·자리·시각·평면 지도를 차례로 눌러 봅니다. 시각은 보는 날마다 달라 시각 회귀에서는 뺍니다.

import type { Meta, StoryObj } from '@storybook/react-vite'
import { QueryClientProvider } from '@tanstack/react-query'
import {
  expect,
  fireEvent,
  fn,
  spyOn,
  userEvent,
  waitFor,
  within,
} from 'storybook/test'
import { queryClient } from '@/shared/api'
import { useLocale } from '@/shared/i18n'
import { changeSettings, set } from '../model/store'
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
      model: 'ecmwf',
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

export const Models: Story = {
  play: async ({ canvasElement }) => {
    // 표본에는 다른 모델이 없으므로 ECMWF의 그림을 GFS의 것으로 내줌. ICON은 없는 채로 둠
    const real = window.fetch.bind(window)
    spyOn(window, 'fetch').mockImplementation((input, init) => {
      const url = input instanceof Request ? input.url : String(input)
      return url.includes('/gfs/')
        ? real(url.replace('/gfs/', '/'))
        : real(input, init)
    })
    const canvas = await ready(canvasElement)
    const time = canvas.getByRole('region', { name: '예보 시각' })
    await userEvent.click(canvas.getByRole('button', { name: '층 고르기' }))
    const panel = within(canvas.getByRole('region', { name: '층 고르기' }))
    await userEvent.click(panel.getByRole('tab', { name: '날씨' }))
    await userEvent.click(panel.getByRole('button', { name: 'GFS' }))
    await waitFor(() => expect(time).toHaveTextContent('NOAA GFS'), SLOW)
    await userEvent.click(panel.getByRole('button', { name: 'ICON' }))
    await canvas.findByText(/^DWD ICON 자료를 지금은 받지 못했습니다/, {}, SLOW)
    await expect(time).toHaveTextContent('ECMWF IFS')
    await expect(panel.getByRole('button', { name: 'ECMWF' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  },
}

/** 우주 지도에서 미션을 이어 넘어온 주소로 엶. 끝나면 되돌림 */
function arriveWith(mission: string, run: string) {
  const before = window.location.href
  const url = new URL(before)
  url.searchParams.set('mission', mission)
  url.searchParams.set('run', run)
  window.history.replaceState(null, '', url)
  return () => window.history.replaceState(null, '', before)
}

export const RescueMission: Story = {
  beforeEach: () => arriveWith('rescue', 'moon.slow.60.20'),
  play: async ({ canvasElement }) => {
    const canvas = await ready(canvasElement)
    const mission = within(
      await canvas.findByRole('region', { name: '귀환선 구조' }, SLOW),
    )
    await expect(window.location.search).not.toContain('mission')
    const go = mission.getByRole('button', { name: '여기에 내리기' })
    await expect(go).toBeDisabled()
    await userEvent.click(mission.getByRole('button', { name: '파도 높이' }))
    await fireEvent.change(
      mission.getByRole('slider', { name: /내리는 시각/ }),
      { target: { value: '2' } },
    )
    // 표본에 든 지점: 서울은 땅이라 내릴 수 없고, 부산은 앞이 바다
    set({ place: { lat: 37.57, lon: 126.98 } })
    await mission.findByText(/땅 위에는 내릴 수 없습니다/, {}, SLOW)
    set({ place: { lat: 35.1, lon: 129.1 } })
    await waitFor(() => expect(go).toBeEnabled(), SLOW)
    await userEvent.click(go)
    const result = within(await canvas.findByRole('dialog', {}, SLOW))
    await expect(result.getByText('점수')).toBeVisible()
    await userEvent.click(
      result.getByRole('button', { name: '다른 바다에 내려 보기' }),
    )
    // 층 창을 여는 동안 비켜났다가 닫으면 그대로 돌아옴
    await userEvent.click(canvas.getByRole('button', { name: /^층 고르기/ }))
    await expect(go).not.toBeVisible()
    await userEvent.click(canvas.getAllByRole('button', { name: '층 닫기' })[0])
    await userEvent.click(
      mission.getByRole('button', { name: '미션 그만두기' }),
    )
    await expect(
      canvas.queryByRole('region', { name: '귀환선 구조' }),
    ).not.toBeInTheDocument()
  },
}

export const StormMission: Story = {
  beforeEach: () => arriveWith('storm', 'strong.k9.21.20'),
  play: async ({ canvasElement }) => {
    const canvas = await ready(canvasElement)
    const mission = within(
      await canvas.findByRole('region', { name: '태양 폭풍 추적' }, SLOW),
    )
    const cities = ['스톡홀름', '시카고', '호바트', '이르쿠츠크']
    for (const name of cities)
      await userEvent.click(await mission.findByRole('button', { name }, SLOW))
    // 네 곳을 다 고르면 나머지는 잠기고, 하나를 빼면 다시 열림
    const last = mission.getByRole('button', { name: '몬트리올' })
    await expect(last).toBeDisabled()
    await userEvent.click(mission.getByRole('button', { name: '이르쿠츠크' }))
    await userEvent.click(last)
    await expect(
      mission.getByRole('button', { name: '오로라를 볼 자리 고르기' }),
    ).toBeDisabled()
    set({ place: { lat: 35.1, lon: 129.1 } })
    const send = await mission.findByRole(
      'button',
      { name: '경보를 보내고 하늘 보기' },
      SLOW,
    )
    await userEvent.click(send)
    const result = within(await canvas.findByRole('dialog', {}, SLOW))
    // 부산은 자기 위도가 낮아 오로라가 보이지 않음. 경보는 모두 맞음
    await expect(result.getByText('오로라를 놓쳤습니다')).toBeVisible()
    await expect(result.getByText('36/36')).toBeVisible()
    await userEvent.click(result.getByText('왜 그 도시가 위험할까요?'))
    await expect(result.getByText('58°')).toBeVisible()
    await userEvent.click(
      result.getByRole('button', { name: '다시 골라 보기' }),
    )
    await userEvent.click(
      mission.getByRole('button', { name: '미션 그만두기' }),
    )
  },
}

export const VoyagerMission: Story = {
  beforeEach: () => arriveWith('voyager', 'start.launch.24.0'),
  play: async ({ canvasElement }) => {
    const canvas = await ready(canvasElement)
    const mission = within(
      await canvas.findByRole('region', { name: '보이저의 길' }, SLOW),
    )
    await mission.findByText('번개 가능성', {}, SLOW)
    // 쏠 수 있는 때까지 시각을 옮김
    const when = mission.getByRole('slider', { name: '발사 시각(현지)' })
    const launch = () => mission.queryByRole('button', { name: '발사' })
    for (let i = 1; i < 40 && !launch(); i++)
      await fireEvent.change(when, { target: { value: String(i) } })
    await userEvent.click(mission.getByRole('button', { name: '발사' }))
    await mission.findByRole('button', { name: '하늘로 올라갑니다…' })
    // 스토리북에는 우주 지도가 없어 지구에 머물고, 다시 쏠 수 있음
    await canvas.findByText(/우주 지도에 닿을 수 없어/, {}, SLOW)
    await waitFor(() => expect(launch()).toBeEnabled(), SLOW)
    await userEvent.click(
      mission.getByRole('button', { name: '미션 그만두기' }),
    )
    await expect(
      canvas.queryByRole('region', { name: '보이저의 길' }),
    ).not.toBeInTheDocument()
  },
}

export const AsteroidMission: Story = {
  beforeEach: () => arriveWith('asteroid', 'long.sahara.48.24'),
  play: async ({ canvasElement }) => {
    const canvas = await ready(canvasElement)
    const mission = within(
      await canvas.findByRole('region', { name: '소행성 막기' }, SLOW),
    )
    await mission.findByText(/흐르는 줄을 따라가 보고/, {}, SLOW)
    await expect(
      mission.getByRole('button', { name: '먼지가 갈 곳 고르기' }),
    ).toBeDisabled()
    set({ place: { lat: 18, lon: 4 } })
    // 표본에는 사하라의 칸이 없으므로 까닭을 알리고 다시 누를 수 있게 둠
    const go = await mission.findByRole('button', { name: '먼지의 길 보기' })
    await userEvent.click(go)
    await mission.findByText(/바람 자료를 받지 못했습니다/, {}, SLOW)
    await expect(go).toBeEnabled()

    // 이번에는 어느 칸을 물어도 서울 둘레의 바람으로 답함
    const real = window.fetch.bind(window)
    spyOn(window, 'fetch').mockImplementation((input, init) => {
      const url = input instanceof Request ? input.url : String(input)
      const asked = /p\/\d+-\d+\.bin/
      return asked.test(url)
        ? real(url.replace(asked, 'p/10-61.bin'))
        : real(input, init)
    })
    await userEvent.click(go)
    const result = within(await canvas.findByRole('dialog', {}, SLOW))
    await expect(result.getByText('먼지가 갈 곳 맞히기')).toBeVisible()
    await userEvent.click(
      result.getByRole('button', { name: '지도에서 길 보기' }),
    )
    await expect(
      mission.getByRole('button', { name: '우주 지도에서 새로 시작' }),
    ).toBeVisible()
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

/** 손가락(또는 마우스) 하나의 길: 누르고, 지나고, 뗌 */
async function drag(
  element: Element,
  [start, ...rest]: [number, number][],
  id = 1,
) {
  const at = ([clientX, clientY]: [number, number]) => ({
    clientX,
    clientY,
    pointerId: id,
    bubbles: true,
  })
  await fireEvent.pointerDown(element, at(start))
  for (const point of rest) await fireEvent.pointerMove(element, at(point))
  await fireEvent.pointerUp(element, at(rest.at(-1) ?? start))
}

/** 두 손가락을 벌리거나 모음 */
async function pinch(element: Element, from: number, to: number) {
  const at = (id: number, gap: number) => ({
    clientX: 400 + (id - 2.5) * gap,
    clientY: 300,
    pointerId: id,
    bubbles: true,
  })
  for (const id of [2, 3]) await fireEvent.pointerDown(element, at(id, from))
  for (const id of [2, 3]) await fireEvent.pointerMove(element, at(id, to))
  for (const id of [2, 3]) await fireEvent.pointerUp(element, at(id, to))
}

/** 만든 포인터는 브라우저가 붙잡아 주지 않으므로 붙잡은 것으로 침 */
function holdPointers() {
  spyOn(Element.prototype, 'setPointerCapture').mockImplementation(() => {})
  spyOn(Element.prototype, 'hasPointerCapture').mockReturnValue(true)
}

export const Gestures: Story = {
  play: async ({ canvasElement }) => {
    holdPointers()
    const canvas = await ready(canvasElement)
    const globe = canvas.getByRole('group', { name: /^날씨 지구본/ })
    const box = globe.getBoundingClientRect()
    const middle: [number, number] = [
      box.left + box.width / 2,
      box.top + box.height / 2,
    ]
    await drag(globe, [
      middle,
      [middle[0] - 40, middle[1] + 10],
      [middle[0] - 90, middle[1] + 20],
    ])
    await pinch(globe, 100, 160)
    // 끝까지 물러나면 알림
    for (let i = 0; i < 12; i++) await fireEvent.wheel(globe, { deltaY: 400 })
    await canvas.findByText('지금은 우주 지도에 닿을 수 없어 지구에 머뭅니다.')
    for (let i = 0; i < 6; i++) await fireEvent.wheel(globe, { deltaY: -300 })
    // 끌지 않고 누르면 그 자리의 창
    await waitFor(async () => {
      await drag(globe, [middle])
      await expect(canvas.getByRole('complementary')).toBeInTheDocument()
    }, SLOW)
    await userEvent.keyboard('{Escape}')

    const slider = canvas.getByRole('slider', { name: '예보 시각' })
    const line = slider.getBoundingClientRect()
    await drag(slider, [
      [line.left + line.width * 0.5, line.top + 5],
      [line.left + line.width * 0.6, line.top + 5],
    ])
    await expect(Number(slider.getAttribute('aria-valuenow'))).toBeGreaterThan(
      48,
    )

    await userEvent.click(
      canvas.getByRole('button', { name: '평면 격자 지도' }),
    )
    await canvas.findByText('칸을 누르거나 도시를 찾아 보세요', {}, SLOW)
    const map = canvas.getByRole('group', { name: /^앞으로 24시간/ })
    await drag(map, [middle, [middle[0] + 60, middle[1]]])
    await pinch(map, 80, 140)
    await fireEvent.wheel(map, { deltaY: -200 })
    await drag(map, [middle])
    await canvas.findByRole('complementary', {}, SLOW)
  },
}

export const PhoneSheets: Story = {
  play: async ({ canvasElement }) => {
    holdPointers()
    // 휴대폰처럼 좁을 때의 갈래(시간 줄 밀기, 탭 줄 붙이기)
    spyOn(window, 'innerWidth', 'get').mockReturnValue(390)
    const canvas = await ready(canvasElement)
    const slider = canvas.getByRole('slider', { name: '예보 시각' })
    const before = Number(slider.getAttribute('aria-valuenow'))
    await drag(slider, [
      [300, 5],
      [200, 5],
      [150, 5],
    ])
    await expect(Number(slider.getAttribute('aria-valuenow'))).toBeGreaterThan(
      before,
    )
    await drag(slider, [[200, 5]])

    const panel = await visit(canvas, '부산')
    await panel.findByRole('tab', { name: '공기' }, SLOW)
    const grip = panel.getByLabelText('창 크게')
    await fireEvent.click(grip)
    await panel.findByLabelText('창 작게')
    await userEvent.click(panel.getByRole('tab', { name: '공기' }))
    await userEvent.keyboard('{ArrowLeft}{ArrowRight}')
    const tall = window.innerHeight
    // 끌어내리면 닫힘
    await drag(grip, [
      [195, tall * 0.1],
      [195, tall * 0.5],
      [195, tall * 0.95],
    ])
    await waitFor(() =>
      expect(canvas.queryByRole('complementary')).not.toBeInTheDocument(),
    )
  },
}

export const Helpers: Story = {
  play: async ({ canvasElement }) => {
    const canvas = await ready(canvasElement)
    // 사진: 실제로 내려받지는 않음
    const click = spyOn(
      HTMLAnchorElement.prototype,
      'click',
    ).mockImplementation(() => {})
    await userEvent.click(
      canvas.getByRole('button', { name: '화면을 사진으로 저장' }),
    )
    await canvas.findByText('사진을 저장했습니다', {}, SLOW)
    await expect(click).toHaveBeenCalled()

    // 공유: 되면 알리고, 막히면 주소창에서 복사하라고 알림
    const write = spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    const copy = async () => {
      await userEvent.click(
        canvas.getByRole('button', { name: '이 화면 공유' }),
      )
      await userEvent.click(canvas.getByRole('button', { name: '주소 복사' }))
    }
    await copy()
    await canvas.findByText('주소를 복사했습니다')
    write.mockRejectedValue(new Error('막힘'))
    await copy()
    await canvas.findByText(/^주소를 복사하지 못했습니다/)

    // 내 위치: 알 수 없으면 알리고, 알면 그 자리를 엶
    const locate = spyOn(
      navigator.geolocation,
      'getCurrentPosition',
    ).mockImplementation((_, failed) =>
      failed?.({
        code: 1,
        message: '',
        PERMISSION_DENIED: 1,
        POSITION_UNAVAILABLE: 2,
        TIMEOUT: 3,
      }),
    )
    const here = canvas.getAllByRole('button', { name: '내 위치' })[0]
    await userEvent.click(here)
    await canvas.findByText(/^위치를 알 수 없습니다/)
    const coords = {
      latitude: 35.18,
      longitude: 129.08,
      accuracy: 10,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    }
    locate.mockImplementation((found) =>
      found({
        coords: { ...coords, toJSON: () => coords },
        timestamp: 0,
        toJSON: () => coords,
      }),
    )
    await userEvent.click(here)
    const panel = within(
      await canvas.findByRole('complementary', { name: '부산' }, SLOW),
    )

    // 목소리로 듣기
    const speak = spyOn(window.speechSynthesis, 'speak').mockImplementation(
      fn(),
    )
    await userEvent.click(
      await panel.findByRole('button', { name: /^예보 듣기/ }, SLOW),
    )
    await expect(speak.mock.calls[0][0].text).toContain('부산')
    await userEvent.click(panel.getByRole('button', { name: /^그만 듣기/ }))

    // 그래프는 화살표로도, 가리켜서도 읽힘
    const graph = panel.getAllByRole('slider').at(-1)
    if (!graph) throw new Error('그래프가 없음')
    graph.focus()
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowLeft}')
    await expect(graph).toHaveAttribute('aria-valuenow', '1')
    const box = graph.getBoundingClientRect()
    await fireEvent.pointerMove(graph, {
      clientX: box.left + box.width * 0.9,
      bubbles: true,
    })
    await expect(Number(graph.getAttribute('aria-valuenow'))).toBeGreaterThan(5)
    await fireEvent.change(panel.getByRole('slider', { name: '밤의 시각' }), {
      target: { value: '900' },
    })
    await userEvent.click(panel.getByRole('button', { name: '맑다면' }))
    await userEvent.click(panel.getAllByTitle(/지도 보기$/)[3])
    await userEvent.keyboard('{Escape}')

    // 도시 찾기를 키보드로
    const field = canvas.getByRole('combobox', { name: '도시 찾기' })
    await userEvent.click(field)
    await userEvent.click(canvas.getByRole('button', { name: '런던' }))
    await canvas.findByRole('complementary', { name: '런던' })
    await userEvent.click(field)
    await userEvent.type(field, '산{ArrowDown}{ArrowDown}{ArrowUp}{Enter}')
    await canvas.findByRole('complementary')
    await userEvent.click(field)
    await userEvent.type(field, '없는곳이름{Escape}{Escape}')
    await expect(field).toHaveValue('')

    // 온도 단위와 아래 층 줄
    await userEvent.click(canvas.getByRole('button', { name: '°F' }))
    await userEvent.click(canvas.getByRole('radio', { name: '비' }))
    await userEvent.keyboard('{ArrowRight}')
    await expect(canvas.getByRole('radio', { name: '비' })).not.toBeChecked()
  },
}

export const OwnTracks: Story = {
  play: async ({ canvasElement }) => {
    const canvas = await ready(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: '층 고르기' }))
    const panel = within(canvas.getByRole('region', { name: '층 고르기' }))
    await userEvent.click(panel.getByRole('tab', { name: '날씨' }))
    await fireEvent.change(panel.getByRole('slider'), {
      target: { value: '40' },
    })
    await userEvent.click(panel.getByRole('switch', { name: /^바람의 흐름/ }))
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    const tab = panel.getByRole('tab', { name: '날씨' })
    tab.focus()
    await userEvent.keyboard('{ArrowRight}')
    await expect(panel.getByRole('tab', { name: '지금' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await userEvent.click(panel.getByRole('switch', { name: /^위성 구름/ }))
    await userEvent.upload(
      panel.getByLabelText('층 올리기 →'),
      new File(
        [
          '<gpx><trk><trkseg><trkpt lat="35" lon="128"/><trkpt lat="37" lon="131"/><trkpt lat="40" lon="140"/></trkseg></trk></gpx>',
        ],
        '뱃길.gpx',
      ),
    )
    // 내 층을 지우면 목록에서도 사라짐
    await userEvent.click(await panel.findByRole('button', { name: /^뱃길/ }))
    await waitFor(() =>
      expect(
        panel.queryByRole('button', { name: /^뱃길/ }),
      ).not.toBeInTheDocument(),
    )
  },
}

export const EnglishImperial: Story = {
  play: async ({ canvasElement }) => {
    useLocale.setState({ locale: 'en' })
    const canvas = within(canvasElement)
    await canvas.findByRole('slider', { name: 'Forecast time' }, SLOW)
    await userEvent.click(canvas.getByRole('button', { name: '°F' }))
    const field = canvas.getByRole('combobox', { name: 'Find a city' })
    // 표본에 든 곳 가운데 더운 곳과 추운 곳
    for (const city of ['Sydney', 'Reykjav', 'Cape Town']) {
      await userEvent.click(field)
      await userEvent.type(field, `${city}{Enter}`)
      const panel = within(
        await canvas.findByRole(
          'complementary',
          { name: new RegExp(`^${city}`) },
          SLOW,
        ),
      )
      await panel.findByRole('tab', { name: 'Forecast' }, SLOW)
      await userEvent.click(
        panel.getByRole('button', { name: /^Hear the forecast/ }),
      )
      for (const tab of ['Sea', 'Models', 'Air', 'Forecast']) {
        const button = panel.queryByRole('tab', { name: tab })
        if (button) await userEvent.click(button)
      }
      for (const name of ['Precipitation', 'Wind', 'Feels like']) {
        const graph = panel.queryByRole('button', { name })
        if (graph) await userEvent.click(graph)
      }
      await userEvent.keyboard('{Escape}')
    }
    // 위에 겹치기와 눈에 보이는 위성, 구름 덮기, 낮과 밤의 모양
    set({
      overlay: 'rain',
      live: ['quakes', 'satellites', 'fires', 'aurora', 'cyclones', 'clouds'],
    })
    changeSettings({ cover: true, flowAll: true, lights: true, shade: 'real' })
    await new Promise((done) => setTimeout(done, 1500))
    for (const [style, layer] of [
      ['natural', 'wind'],
      ['dark', 'none'],
      ['dots', 'pressure'],
    ] as const) {
      changeSettings({ style, borders: style !== 'dark', units: 'uk' })
      set({ layer })
      await new Promise((done) => setTimeout(done, 400))
    }
    await expect(canvas.getByRole('radio', { name: 'Pressure' })).toBeChecked()
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument()
  },
}

/** 비행기 한 대, 온 세계를 덮은 특보, 카메라 한 대, 빈 레이더를 돌려주는 가짜 서버 */
const SKY = {
  planes: {
    at: 0,
    types: ['B77W'],
    // 처음 화면의 한가운데(북위 28도, 동경 127도)에 멈춰 있음
    rows: [
      ['71be1c', 'KAL085', 28, 127, 10_000, 0, 90, 0, 0, 5, 1, 0, 'HL7611'],
    ],
  },
  alerts: {
    at: 0,
    shapes: [[[60, -40, 179, -40, 179, 70, 60, 70, 60, -40]]],
    rows: [
      [0, 2, 'Gale Warning', 'Stay inside.', 'Everywhere', 0, 1, 'kr-kma'],
    ],
  },
  cam: {
    webcamId: 7,
    title: '시험 카메라',
    status: 'active',
    location: { latitude: 28, longitude: 127 },
    images: { current: { preview: 'https://cams.example/now.jpg' } },
    urls: { detail: 'https://cams.example/7' },
    lastUpdatedOn: '2027-01-02T08:37:40.000Z',
  },
  route: {
    response: {
      flightroute: {
        airline: { name: 'Korean Air' },
        origin: {
          iata_code: 'PUS',
          municipality: 'Busan',
          latitude: 35.2,
          longitude: 128.9,
        },
        destination: {
          iata_code: 'ICN',
          municipality: 'Seoul',
          latitude: 37.5,
          longitude: 126.5,
        },
      },
    },
  },
}
const answer = (url: URL): unknown => {
  const [, kind] = url.pathname.split('/')
  const now = Date.now() / 1000
  if (url.host.startsWith('terranova-relay')) {
    if (kind === 'planes') return { ...SKY.planes, at: now }
    if (kind === 'alerts')
      return {
        ...SKY.alerts,
        rows: SKY.alerts.rows.map((row) =>
          row.map((value, i) => (i === 5 ? now : i === 6 ? now + 3600 : value)),
        ),
      }
    if (kind === 'cams') return { webcams: [SKY.cam] }
    return kind === 'cam' ? SKY.cam : SKY.route
  }
  if (url.host === 'api.rainviewer.com')
    return {
      host: 'https://tiles.example',
      radar: {
        past: [
          { time: now - 600, path: '/a' },
          { time: now, path: '/b' },
        ],
      },
    }
  return undefined
}

export const RightNow: Story = {
  beforeEach: () => {
    const real = window.fetch
    window.fetch = (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : input,
        window.location.href,
      )
      if (url.origin === window.location.origin) return real(input, init)
      const body = answer(url)
      // 그림(번개·레이더 타일)은 투명한 한 점
      return body === undefined
        ? real(
            'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
          )
        : Promise.resolve(Response.json(body))
    }
    return () => {
      window.fetch = real
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = await ready(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: '층 고르기' }))
    const panel = within(canvas.getByRole('region', { name: '층 고르기' }))
    await userEvent.click(panel.getByRole('tab', { name: '지금' }))
    const turn = (name: RegExp) =>
      userEvent.click(panel.getByRole('switch', { name }))
    const globe = canvas.getByRole('group', { name: /지구본/ })
    /** 지구 한가운데를 누름 */
    const tap = async (x = 0.5, y = 0.5) => {
      const box = globe.getBoundingClientRect()
      const at = {
        clientX: box.left + box.width * x,
        clientY: box.top + box.height * y,
        pointerId: 1,
        bubbles: true,
      }
      globe.setPointerCapture = () => {}
      globe.dispatchEvent(new PointerEvent('pointerdown', at))
      globe.dispatchEvent(new PointerEvent('pointerup', at))
      await new Promise((done) => setTimeout(done, 300))
    }

    await turn(/^비행기/)
    await panel.findByText(/^하늘에 1대 ·/, {}, SLOW)
    await userEvent.type(
      panel.getByRole('searchbox', { name: '편명·기종·등록 부호' }),
      'AAR',
    )
    await panel.findByText(/^하늘에 0대 ·/)
    await userEvent.clear(panel.getByRole('searchbox'))
    const wide = panel.getByRole('button', { name: '대형 여객기' })
    await userEvent.click(wide)
    await expect(wide).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(wide)
    await waitFor(async () => {
      await tap()
      await expect(
        canvas.getByRole('heading', { name: 'KAL085' }),
      ).toBeVisible()
    }, SLOW)
    await expect(
      await canvas.findByText('Busan', { exact: false }),
    ).toBeVisible()
    await turn(/^비행기/)

    await turn(/^기상 특보/)
    await waitFor(async () => {
      await tap()
      await expect(
        canvas.getByRole('heading', { name: '강풍 특보 · 주황' }),
      ).toBeVisible()
    }, SLOW)
    await userEvent.click(canvas.getByText('원문 읽기'))
    await expect(canvas.getByText('Stay inside.')).toBeVisible()
    await userEvent.click(
      canvas.getByRole('button', { name: '이 자리의 예보 보기' }),
    )
    await canvas.findByRole('complementary', {}, SLOW)
    await userEvent.keyboard('{Escape}')
    await turn(/^기상 특보/)

    await turn(/^웹캠/)
    await waitFor(async () => {
      await tap()
      await expect(
        canvas.getByRole('img', { name: '시험 카메라 웹캠의 지금 모습' }),
      ).toBeInTheDocument()
    }, SLOW)
    await userEvent.click(canvas.getByRole('button', { name: '닫기' }))
    await turn(/^웹캠/)

    await turn(/^번개/)
    await turn(/^비 레이더/)
    await userEvent.click(
      panel.getByRole('button', { name: '지난 한 시간 되풀이' }),
    )
    await expect(
      panel.getByRole('button', { name: '가장 새 모습에 멈춤' }),
    ).toHaveAttribute('aria-pressed', 'true')
    await canvas.findByText(/^비 레이더 \d/, {}, SLOW)
  },
}
