// 코드 묶음 예산 (pnpm size, 먼저 pnpm build). gzip 크기, 1.8.2에서 잰 값에 맞춘 상한
// - 첫 화면 JS: 사전 렌더링한 index.html이 바로 받는 스크립트(entry + modulepreload). size-limit 측정 210.2kB (gzip -9로는 209.2kB)
// - 2027-01-02(1.16.0): three.js가 날씨 지구본과 나눠 쓰는 묶음으로 떨어져 나오며 압축이 조금 덜 되어 278.46kB → 상한 276 → 279kB(+1.1%)
// - 3D 묶음: three.js·React Three Fiber와 지구 장면(GlobeCanvas, 상호작용·한가할 때 따로 받음). size-limit 측정 272.4kB (gzip -9로는 271.0kB)
import { existsSync, readFileSync } from 'node:fs'

const OUT = 'dist/client'

/** index.html이 바로 받는 스크립트 경로 (빌드마다 파일 이름의 해시가 바뀌므로 HTML에서 읽음) */
function firstScreenScripts() {
  const file = `${OUT}/index.html`
  if (!existsSync(file))
    throw new Error('먼저 pnpm build로 dist/client를 만드세요')
  const html = readFileSync(file, 'utf8')
  const urls = [
    ...html.matchAll(/<link rel="modulepreload" href="([^"]+\.js)"/g),
    ...html.matchAll(/<script[^>]+src="([^"]+\.js)"/g),
  ].map((match) => match[1])
  // 하위 경로 빌드(BASE_PATH)여도 assets/ 아래만 봄
  return [...new Set(urls)].map(
    (url) => `${OUT}/assets/${url.split('/assets/').at(-1)}`,
  )
}

/** 날씨 지구본 화면의 코드(three.js와 3D 엔진은 글과 단추가 뜬 뒤에 따로 받음) */
const weatherScripts = () => [`${OUT}/assets/weather-*.js`]

export default [
  {
    name: '첫 화면 JS',
    path: firstScreenScripts(),
    gzip: true,
    limit: '211 kB',
  },
  {
    name: '3D 묶음 (GlobeCanvas)',
    // three.js는 날씨 지구본과 나눠 쓰면서 따로 떨어져 나왔으므로 함께 잼
    path: [
      `${OUT}/assets/GlobeCanvas-*.js`,
      `${OUT}/assets/three.core-*.js`,
      `${OUT}/assets/three.module-*.js`,
    ],
    gzip: true,
    limit: '279 kB',
  },
  {
    name: '날씨 지구본 (화면)',
    path: weatherScripts(),
    gzip: true,
    limit: '60 kB',
  },
]
