// Storybook의 주 설정입니다: 어떤 파일을 스토리로 읽을지(stories), 어떤 부가 기능을 쓸지(addons: 접근성 검사, vitest 연동), 어떤 빌드 도구를 쓸지(framework).

import type { StorybookConfig } from '@storybook/react-vite'

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-a11y', '@storybook/addon-vitest'],
  framework: {
    name: '@storybook/react-vite',
    // TanStack Start 플러그인 없이 React + Tailwind만 쓰는 설정
    options: { builder: { viteConfigPath: '.storybook/vite.config.ts' } },
  },
  staticDirs: ['../public'],
}

export default config
