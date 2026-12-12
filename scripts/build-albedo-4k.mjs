// 큰 화면용 4K 지표 텍스처를 만드는 스크립트입니다. 개발자가 자료를 갱신할 때만 돌립니다.
// three.js의 4K 지표 사진(earth_day_4096.jpg)은 지금 쓰는 2K 사진과 원본이 달라 색감(초록·바다 파랑·눈)이 크게 다릅니다.
// 그대로 쓰면 기기마다 지구 색이 달라지므로, 색은 2K 사진을 4K로 키운 것에서, 선명한 결(밝기의 고주파)만 4K 사진에서 가져와 합칩니다.
// 사용법: node scripts/build-albedo-4k.mjs <earth_day_4096.jpg> <2K 지표.png> <출력.png>
// 2K 지표 PNG는 dwebp public/textures/earth-albedo.webp -o <png>로, 출력 PNG는 cwebp -q 85 <png> -o public/textures/earth-albedo-4096.webp로 바꿉니다.

import fs from 'node:fs'
import jpeg from 'jpeg-js'
import { PNG } from 'pngjs'

const [dayPath, basePath, outPath] = process.argv.slice(2)
if (!dayPath || !basePath || !outPath) {
  console.error(
    '사용법: node scripts/build-albedo-4k.mjs <earth_day_4096.jpg> <2K 지표.png> <출력.png>',
  )
  process.exit(1)
}

const day = jpeg.decode(fs.readFileSync(dayPath), { useTArray: true })
const base = PNG.sync.read(fs.readFileSync(basePath))
const W = day.width
const H = day.height
if (W !== base.width * 2 || H !== base.height * 2)
  throw new Error(
    `4K(${W}×${H})가 2K(${base.width}×${base.height})의 두 배가 아닙니다`,
  )

/** 4K 사진의 밝기(Rec.601) */
const luma = new Float32Array(W * H)
for (let i = 0; i < W * H; i++)
  luma[i] =
    0.299 * day.data[i * 4] +
    0.587 * day.data[i * 4 + 1] +
    0.114 * day.data[i * 4 + 2]

// 상자 흐림을 세 번 하면 가우스 흐림에 가깝습니다. 반지름 2는 2K 한 칸(4K 두 칸)보다 고운 결만 남기려는 값
function boxBlur(src, radius) {
  const tmp = new Float32Array(src.length)
  const dst = new Float32Array(src.length)
  const span = radius * 2 + 1
  // 가로: 경도는 한 바퀴 이어지므로 좌우 끝을 감아 읽음
  for (let y = 0; y < H; y++) {
    let sum = 0
    for (let k = -radius; k <= radius; k++) sum += src[y * W + ((k + W) % W)]
    for (let x = 0; x < W; x++) {
      tmp[y * W + x] = sum / span
      sum +=
        src[y * W + ((x + radius + 1) % W)] -
        src[y * W + ((x - radius + W) % W)]
    }
  }
  // 세로: 극은 이어지지 않으므로 끝 줄을 늘여 읽음
  const row = (y) => Math.min(H - 1, Math.max(0, y))
  for (let x = 0; x < W; x++) {
    let sum = 0
    for (let k = -radius; k <= radius; k++) sum += tmp[row(k) * W + x]
    for (let y = 0; y < H; y++) {
      dst[y * W + x] = sum / span
      sum += tmp[row(y + radius + 1) * W + x] - tmp[row(y - radius) * W + x]
    }
  }
  return dst
}
const blurred = boxBlur(boxBlur(boxBlur(luma, 2), 2), 2)

/** 2K 지표를 두 배로 키울 때 쓰는 이중 선형 보간(경도는 감아 읽음) */
function sampleBase(fx, fy, c) {
  const x0 = Math.floor(fx)
  const y0 = Math.max(0, Math.min(base.height - 1, Math.floor(fy)))
  const y1 = Math.min(base.height - 1, y0 + 1)
  const tx = fx - x0
  const ty = Math.max(0, Math.min(1, fy - y0))
  const at = (x, y) =>
    base.data[(y * base.width + ((x + base.width) % base.width)) * 4 + c]
  const top = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx
  const bottom = at(x0, y1) * (1 - tx) + at(x0 + 1, y1) * tx
  return top * (1 - ty) + bottom * ty
}

// 결의 세기. 2K 사진이 전체로 어두워(바다 남색) 4K 결을 그대로 더하면 거칠어 보여 조금 줄임
const GAIN = 0.8
const out = new PNG({ width: W, height: H })
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = y * W + x
    const detail = (luma[i] - blurred[i]) * GAIN
    // 4K 픽셀 가운데에 해당하는 2K 좌표
    const fx = (x + 0.5) / 2 - 0.5
    const fy = (y + 0.5) / 2 - 0.5
    for (let c = 0; c < 3; c++) {
      // 밝기 결만 세 채널에 똑같이 더해 색은 2K 그대로
      out.data[i * 4 + c] = Math.max(
        0,
        Math.min(255, Math.round(sampleBase(fx, fy, c) + detail)),
      )
    }
    out.data[i * 4 + 3] = 255
  }
}
fs.writeFileSync(outPath, PNG.sync.write(out))
console.log(`${outPath} (${W}×${H})`)
