// 구름 텍스처(기본 2K, 넓은 화면용 4K)를 만드는 스크립트입니다. 개발자가 자료를 갱신할 때만 돌립니다.
// 원본은 three.js의 earth_bump_roughness_clouds_4096.jpg(R: 범프, G: 거칠기, B: 구름)의 B 채널입니다.
// - 예전 구름(1024px, 알파에 구름)과 밝기 분포가 같아지게 맞춰(히스토그램 맞춤) 구름 셰이더의 덮는 양(uCover) 계산이 그대로 맞습니다.
// - 구름 양은 알파가 아니라 회색 RGB에 담습니다. WebP는 알파를 거의 무손실로 담아 4K면 3MB가 넘지만,
//   밝기는 손실 압축이 잘 되어 같은 4K가 약 600KB입니다. 셰이더는 R 채널을 읽습니다(lib/shaders.ts의 cloudAlpha).
// 사용법: node scripts/build-clouds.mjs <earth_bump_roughness_clouds_4096.jpg> <예전 구름.png> <출력-4096.png> <출력-2048.png>
// 예전 구름 PNG는 1.12.0의 earth-clouds.webp를 dwebp로 푼 것. 출력은 cwebp -m 6에 4K는 -q 75, 2K는 -q 70(예전과 같은 약 224KB)으로
// public/textures/earth-clouds-4096.webp와 earth-clouds.webp로 바꿉니다.

import fs from 'node:fs'
import jpeg from 'jpeg-js'
import { PNG } from 'pngjs'

const [sourcePath, previousPath, out4k, out2k] = process.argv.slice(2)
if (!sourcePath || !previousPath || !out4k || !out2k) {
  console.error(
    '사용법: node scripts/build-clouds.mjs <earth_bump_roughness_clouds_4096.jpg> <예전 구름.png> <출력-4096.png> <출력-2048.png>',
  )
  process.exit(1)
}

const source = jpeg.decode(fs.readFileSync(sourcePath), {
  useTArray: true,
  maxMemoryUsageInMB: 1024,
})
const previous = PNG.sync.read(fs.readFileSync(previousPath))

/** 0~255 값들의 누적 분포(0~1) */
function cumulative(valueAt, count) {
  const histogram = new Float64Array(256)
  for (let i = 0; i < count; i++) histogram[valueAt(i)] += 1
  const cdf = new Float64Array(256)
  let sum = 0
  for (let v = 0; v < 256; v++) {
    sum += histogram[v]
    cdf[v] = sum / count
  }
  return cdf
}

const W = source.width
const H = source.height
const sourceCdf = cumulative((i) => source.data[i * 4 + 2], W * H)
const targetCdf = cumulative(
  (i) => previous.data[i * 4 + 3],
  previous.width * previous.height,
)

// 히스토그램 맞춤: 원본 값의 누적 비율과 같은 비율이 되는 예전 구름 값을 찾음
const remap = new Uint8Array(256)
let t = 0
for (let v = 0; v < 256; v++) {
  while (t < 255 && targetCdf[t] < sourceCdf[v]) t++
  remap[v] = t
}

const cloud = new Uint8Array(W * H)
for (let i = 0; i < W * H; i++) cloud[i] = remap[source.data[i * 4 + 2]]

/** 회색 구름을 PNG로(RGB 같은 값, 불투명) */
function writeGray(path, width, height, valueAt) {
  const png = new PNG({ width, height })
  for (let i = 0; i < width * height; i++) {
    const v = valueAt(i)
    png.data[i * 4] = v
    png.data[i * 4 + 1] = v
    png.data[i * 4 + 2] = v
    png.data[i * 4 + 3] = 255
  }
  fs.writeFileSync(path, PNG.sync.write(png))
  console.log(`${path} (${width}×${height})`)
}

writeGray(out4k, W, H, (i) => cloud[i])
// 2K는 2×2 칸의 평균(구름 경계가 부드럽게 줄어듦)
const w2 = W / 2
writeGray(out2k, w2, H / 2, (i) => {
  const x = (i % w2) * 2
  const y = Math.floor(i / w2) * 2
  const at = (dx, dy) => cloud[(y + dy) * W + x + dx]
  return Math.round((at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4)
})
