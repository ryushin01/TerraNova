// 밤하늘(별·은하수·달)의 계산입니다. 화면(ui/globe/SkyLayer.tsx)은 여기서 만든 배열을 GPU에 올리기만 합니다.
// 좌표: 별과 은하수는 "하늘 좌표"(적경을 경도처럼 쓴 구)에 두고, 장면이 하늘 전체를 지구 축(y)으로 siderealAngle만큼 돌립니다.
// 그래서 지구 고정 좌표에서 별은 경도 = 적경 − 하늘 회전각 위에 놓입니다(shared/lib/astro.ts의 equatorialToLatLon과 같은 식).

import { latLonToVector3 } from '@/shared/lib'
import type { Vec3 } from '@/shared/lib'

/** 별 하나가 차지하는 바이트 수(scripts/build-stars.mjs의 형식) */
const STAR_BYTES = 6

/** 해석한 별 자료. 같은 순서(밝은 별부터)의 평평한 배열이라 그대로 GPU 속성으로 씁니다 */
export interface StarField {
  count: number
  /** 하늘 좌표의 단위 방향 (x, y, z)…  */
  directions: Float32Array
  /** 실시등급 */
  magnitudes: Float32Array
  /** 선형 RGB 0~1 (r, g, b)… */
  colors: Float32Array
}

/**
 * B−V 색지수 → 별빛 색. 푸른 별(−0.3)부터 붉은 별(+1.8)까지 몇 점 사이를 이어 붙입니다.
 * 실제 색보다 채도를 낮췄습니다(맨눈에는 별 색이 옅게 보임)
 */
const BV_COLORS: ReadonlyArray<readonly [number, Vec3]> = [
  [-0.3, [0.66, 0.75, 1]],
  [0, [0.82, 0.87, 1]],
  [0.6, [1, 0.96, 0.88]],
  [1.2, [1, 0.84, 0.66]],
  [1.8, [1, 0.72, 0.5]],
]

export function starColor(bv: number): Vec3 {
  const first = BV_COLORS[0]
  const last = BV_COLORS[BV_COLORS.length - 1]
  if (bv <= first[0]) return first[1]
  if (bv >= last[0]) return last[1]
  // bv가 들어 있는 구간을 찾아 두 색을 비율로 섞음
  const i = BV_COLORS.findIndex(([at]) => at > bv)
  const [a, ca] = BV_COLORS[i - 1]
  const [b, cb] = BV_COLORS[i]
  const t = (bv - a) / (b - a)
  return [
    ca[0] + (cb[0] - ca[0]) * t,
    ca[1] + (cb[1] - ca[1]) * t,
    ca[2] + (cb[2] - ca[2]) * t,
  ]
}

/** 이진 별 자료를 해석합니다. 길이가 6의 배수가 아니면 망가진 파일로 보고 오류를 냅니다 */
export function decodeStars(bytes: Uint8Array): StarField {
  if (bytes.length % STAR_BYTES !== 0)
    throw new Error('별 자료의 길이가 맞지 않습니다')
  const count = bytes.length / STAR_BYTES
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const directions = new Float32Array(count * 3)
  const magnitudes = new Float32Array(count)
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const at = i * STAR_BYTES
    // true: little-endian(스크립트가 쓴 순서)
    const ra = (view.getUint16(at, true) / 65535) * 360
    const dec = (view.getInt16(at + 2, true) / 32767) * 90
    // 하늘 좌표에서는 적경을 경도 자리에 그대로 둠(돌리는 것은 장면이 함)
    directions.set(latLonToVector3({ lat: dec, lon: ra }), i * 3)
    magnitudes[i] = bytes[at + 4] / 25 - 2
    colors.set(starColor(bytes[at + 5] / 100 - 0.5), i * 3)
  }
  return { count, directions, magnitudes, colors }
}

/**
 * 등급 → 점 지름(CSS 픽셀)과 밝기(0~1). 등급은 5 차이가 밝기 100배라(로그 척도) 그대로 쓰면 어두운 별이 다 사라지므로,
 * 지름은 밝은 별일수록 조금씩 크게, 밝기는 완만하게 줄여 맨눈의 느낌에 맞췄습니다
 */
export function starAppearance(mag: number): { size: number; alpha: number } {
  const size = Math.max(1.5, Math.min(5.5, 4.3 - 0.5 * mag))
  const alpha = Math.max(0.3, Math.min(1, 1.2 - 0.14 * mag))
  return { size, alpha }
}

/** 은하 북극(적경 192.86°, 적위 27.13°)과 은하 중심(궁수자리, 적경 266.4°, 적위 −28.94°)의 하늘 좌표 방향 */
export const GALACTIC_POLE: Vec3 = latLonToVector3({ lat: 27.13, lon: 192.86 })
export const GALACTIC_CENTER: Vec3 = latLonToVector3({
  lat: -28.94,
  lon: 266.4,
})

/** 0~1 사이 값을 내는 간단한 해시(같은 입력이면 같은 값: 은하수 얼룩이 매번 같게) */
function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}

/** 부드러운 값 노이즈(격자 꼭짓점의 해시를 섞음) */
function noise(x: number, y: number) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const top = hash(ix, iy) * (1 - ux) + hash(ix + 1, iy) * ux
  const bottom = hash(ix, iy + 1) * (1 - ux) + hash(ix + 1, iy + 1) * ux
  return top * (1 - uy) + bottom * uy
}

/**
 * 은하수를 그린 하늘 그림(가로 width × 세로 width/2, 하늘 좌표의 등장방형, RGBA, 첫 줄이 남쪽).
 * 셰이더에서 픽셀마다 노이즈를 계산하면 화면 전체가 하늘이라 비싸므로, 한 번 그림으로 만들어 텍스처 한 번 읽기로 그립니다.
 * 은하 위도 0° 근처의 띠, 은하 중심 쪽이 더 밝고 두꺼우며, 얼룩(먼지 띠)은 노이즈로 냅니다
 */
export function buildMilkyWay(width: number): Uint8Array {
  const height = width / 2
  const out = new Uint8Array(width * height * 4)
  const [px, py, pz] = GALACTIC_POLE
  const [cx, cy, cz] = GALACTIC_CENTER
  for (let row = 0; row < height; row++) {
    // 첫 줄이 남쪽(텍스처 v=0)
    const lat = ((row + 0.5) / height) * 180 - 90
    for (let col = 0; col < width; col++) {
      // 구의 텍스처 u는 경도 −180°에서 시작(SphereGeometry와 latLonToVector3의 약속)
      const lon = ((col + 0.5) / width) * 360 - 180
      const [x, y, z] = latLonToVector3({ lat, lon })
      // 은하 위도 b(도)와 은하 중심과의 각 거리
      const b = (Math.asin(x * px + y * py + z * pz) * 180) / Math.PI
      const toCenter = Math.acos(
        Math.max(-1, Math.min(1, x * cx + y * cy + z * cz)),
      )
      // 중심 쪽(각 거리 0)일수록 밝고 띠가 두꺼움
      const core = Math.exp(-Math.pow(toCenter / 0.9, 2))
      const width2 = 4 + 7 * core
      const band = Math.exp(-Math.pow(b / width2, 2))
      // 얼룩: 경도 방향으로 늘인 노이즈(먼지 띠가 띠를 따라 길게 보이게)
      const n =
        noise(lon / 3, lat / 1.5) * 0.6 + noise(lon / 1.1, lat / 0.6) * 0.4
      const dust = Math.exp(-Math.pow(b / 2.5, 2)) * core * 0.5
      const v = band * (0.55 + 0.45 * n) * (0.45 + 0.8 * core) * (1 - dust)
      const i = (row * width + col) * 4
      // 거의 중립인 흰빛(갈색으로 보이지 않게), 중심 쪽만 아주 조금 따뜻하게
      out[i] = Math.round(255 * Math.min(1, v * (0.9 + 0.06 * core)))
      out[i + 1] = Math.round(255 * Math.min(1, v * 0.92))
      out[i + 2] = Math.round(255 * Math.min(1, v * (1 - 0.06 * core)))
      out[i + 3] = 255
    }
  }
  return out
}

/**
 * 달의 표시 배율. 크기는 실제(지구 반지름의 0.273배) 그대로, 거리만 실제(약 60배)보다 가깝게 둡니다.
 * 실제 거리에 두면 화면에서 점처럼 작고 카메라가 지구를 돌 때도 거의 움직이지 않아 찾기 어렵기 때문입니다
 */
export const MOON_RADIUS = 0.273
export const MOON_DISTANCE = 16
