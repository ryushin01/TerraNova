// sky.ts의 테스트입니다. 검사하는 주제: 별 자료 해석, 별빛 색·크기, 은하수 그림.

import { latLonToVector3 } from '@/shared/lib'
import {
  GALACTIC_CENTER,
  GALACTIC_POLE,
  buildMilkyWay,
  decodeStars,
  starAppearance,
  starColor,
} from './sky'

/** scripts/build-stars.mjs와 같은 형식으로 별 하나를 씀 */
function encodeStar(ra: number, dec: number, mag: number, bv: number) {
  const bytes = new Uint8Array(6)
  const view = new DataView(bytes.buffer)
  view.setUint16(0, Math.round((ra / 360) * 65535), true)
  view.setInt16(2, Math.round((dec / 90) * 32767), true)
  bytes[4] = Math.round((mag + 2) * 25)
  bytes[5] = Math.round((bv + 0.5) * 100)
  return bytes
}

/** 은하수 그림에서 하늘 방향(위경도)에 해당하는 픽셀의 밝기(R) */
function brightnessAt(
  image: Uint8Array,
  width: number,
  direction: readonly [number, number, number],
) {
  const [x, y, z] = direction
  const lat = (Math.asin(y) * 180) / Math.PI
  // latLonToVector3의 반대: x = −cos(lon+180)·cos(lat), z = sin(lon+180)·cos(lat)
  const lon = (Math.atan2(z, -x) * 180) / Math.PI - 180
  const col = Math.floor((((lon + 180 + 360) % 360) / 360) * width)
  const row = Math.floor(((lat + 90) / 180) * (width / 2))
  return image[(row * width + col) * 4]
}

describe('밤하늘', () => {
  it('별 자료를 해석하면 시리우스가 제자리에 밝게 놓인다', () => {
    const stars = decodeStars(encodeStar(101.29, -16.72, -1.46, 0))
    expect(stars.count).toBe(1)
    const expected = latLonToVector3({ lat: -16.72, lon: 101.29 })
    expected.forEach((v, i) => expect(stars.directions[i]).toBeCloseTo(v, 3))
    expect(stars.magnitudes[0]).toBeCloseTo(-1.46, 1)
  })

  it('길이가 맞지 않는 별 자료는 거부한다', () => {
    expect(() => decodeStars(new Uint8Array(7))).toThrow(
      '별 자료의 길이가 맞지 않습니다',
    )
  })

  it('푸른 별은 파랑이, 붉은 별은 빨강이 더 강하다', () => {
    const blue = starColor(-0.3)
    const red = starColor(1.8)
    expect(blue[2]).toBeGreaterThan(blue[0])
    expect(red[0]).toBeGreaterThan(red[2])
    // 범위 밖은 끝 색으로
    expect(starColor(5)).toEqual(red)
  })

  it('밝은 별(등급이 작을수록)이 더 크고 밝다', () => {
    const sirius = starAppearance(-1.46)
    const faint = starAppearance(5.8)
    expect(sirius.size).toBeGreaterThan(faint.size)
    expect(sirius.alpha).toBeGreaterThan(faint.alpha)
    expect(faint.size).toBeGreaterThanOrEqual(1.2)
  })

  it('은하수는 은하 중심 쪽이 밝고 은하 극은 어둡다', () => {
    const width = 128
    const image = buildMilkyWay(width)
    expect(image.length).toBe(width * (width / 2) * 4)
    expect(brightnessAt(image, width, GALACTIC_CENTER)).toBeGreaterThan(
      brightnessAt(image, width, GALACTIC_POLE) + 40,
    )
  })
})
