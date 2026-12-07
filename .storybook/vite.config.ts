// Storybook 전용 Vite 설정입니다. 앱의 vite.config.ts에는 사전 렌더링 같은 앱 전용 플러그인이 있어 Storybook에는 맞지 않으므로 따로 둡니다.

import { defineConfig } from 'vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [tailwindcss(), viteReact()],
})
