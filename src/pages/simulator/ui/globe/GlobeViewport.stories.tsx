// GlobeViewport의 스토리입니다. 스토리 = 컴포넌트를 앱 밖에서 따로 띄워 보는 한 장면(상태)입니다. Storybook에서 눈으로 확인하고, 같은 스토리가 자동 테스트(브라우저에서 그리기 + 접근성 검사 axe)와 시각 회귀의 대상이 됩니다.
// 파일의 모양(CSF): 기본 내보내기(meta)가 "어느 컴포넌트의 스토리인지"와 공통 설정을 정하고, 이름 붙여 내보낸 것 하나하나가 스토리입니다(여기서는 Default).
// args: 그 스토리에서 컴포넌트에 넘길 props입니다.
// decorators: 스토리를 감싸는 겉 틀입니다(여백, 배경, 필요한 상태 준비).
// play: 스토리를 그린 뒤 자동으로 실행하는 동작과 확인입니다. 스토리 테스트(pnpm test:storybook)가 이것을 실제 브라우저에서 돌려, 단위 테스트(jsdom)로는 볼 수 없는 것(실제 WebGL, 실제 배치)을 검사합니다.
// 상태 저장소를 쓰는 컴포넌트라, 스토리마다 원하는 세계 상태를 먼저 만들어 둡니다.

import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import { useWorld } from '../../model/world/store'
import { useT } from '../i18n'
import { GlobeViewport } from './GlobeViewport'

const HINT_ID = 'globe-story-hint'

/** 페이지에서는 3D 묶음 밖에 미리 그려 두는 조작 안내 */
function Hint() {
  const { t } = useT()
  return (
    <p id={HINT_ID} className="mt-2 text-center text-xs text-muted">
      {t('page.hint')}
    </p>
  )
}

const meta = {
  title: 'pages/simulator/GlobeViewport',
  component: GlobeViewport,
  args: { hintId: HINT_ID },
  decorators: [
    (Story) => (
      <>
        <div className="h-[520px]">
          <Story />
        </div>
        <Hint />
      </>
    ),
  ],
  beforeEach: () => {
    useWorld.setState(useWorld.getInitialState(), true)
  },
} satisfies Meta<typeof GlobeViewport>
export default meta
type Story = StoryObj<typeof meta>

/**
 * 처음에는 정지 이미지를 보여 주고, 초점을 받거나 움직이면 3D를 불러와 바꿈.
 * 끌거나 화살표 키로 돌리면 자동 회전이 멈춤
 */
export const Default: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const poster = () => canvasElement.querySelector('img')
    await expect(poster()).toBeInTheDocument()
    const globe = canvas.getByRole('group', { name: '지구본 조작 영역' })
    // 좁은 화면에서는 보기 토글이 접혀 있음
    const view = canvas.queryByRole('button', { name: '보기' })
    if (view) await userEvent.click(view)
    const autoRotate = canvas.getByRole('button', { name: '자동 회전' })
    await expect(autoRotate).toHaveAttribute('aria-pressed', 'true')
    globe.focus()
    await userEvent.keyboard('{ArrowRight}')
    await expect(autoRotate).toHaveAttribute('aria-pressed', 'false')
    // 3D 지구가 보이면 정지 이미지가 사라짐
    await waitFor(() => expect(poster()).toBeNull(), { timeout: 30_000 })
  },
}
