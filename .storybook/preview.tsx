// 모든 스토리에 공통으로 적용되는 설정입니다: 앱과 같은 전역 CSS를 불러오고, 스토리를 감싸는 틀과 접근성 검사 기준을 정합니다.

import type { Preview } from '@storybook/react-vite'
import '../src/app/styles/index.css'

const preview: Preview = {
  parameters: {
    backgrounds: { disable: true },
    layout: 'padded',
    a11y: { test: 'error' },
  },
  decorators: [
    (Story) => (
      <div lang="ko" className="bg-space p-4 text-ice">
        <Story />
      </div>
    ),
  ],
}

export default preview
