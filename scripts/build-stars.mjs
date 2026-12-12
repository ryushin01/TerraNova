// 밤하늘 별 자료를 만드는 스크립트입니다. 개발자가 자료를 갱신할 때만 돌립니다.
// 예일 밝은 별 목록 5판(BSC5, Hoffleit & Warren 1991)의 텍스트판에서 맨눈으로 보이는 6.5등급까지의 별을 골라
// 별 하나를 6바이트로 담은 작은 이진 파일로 만듭니다(3D 코드 묶음에 넣지 않고 지구가 보인 뒤 따로 받음).
// 사용법: node scripts/build-stars.mjs <ybsc5> <출력.bin>
// 원본: http://tdc-www.harvard.edu/catalogs/ybsc5.gz (형식: ybsc5.readme)
//
// 한 별의 6바이트(little-endian):
//   0-1 Uint16 적경(0~65535 → 0~360°)
//   2-3 Int16  적위(−32767~32767 → −90~90°)
//   4   Uint8  실시등급((등급 + 2) × 25, −2~8.2등급)
//   5   Uint8  B−V 색지수((색지수 + 0.5) × 100, −0.5~2.05)

import fs from 'node:fs'

const [input, output] = process.argv.slice(2)
if (!input || !output) {
  console.error('사용법: node scripts/build-stars.mjs <ybsc5> <출력.bin>')
  process.exit(1)
}

/** 어두운 하늘에서 맨눈으로 보이는 한계 등급. 이보다 어두운 별은 화면에서 거의 보이지 않아 뺌 */
const MAG_LIMIT = 6.5

// 고정 폭 열(ybsc5.readme의 바이트 위치, 1부터 셈)을 잘라 읽음
const field = (line, from, to) => line.slice(from - 1, to).trim()

const stars = []
for (const line of fs.readFileSync(input, 'latin1').split('\n')) {
  const raH = field(line, 76, 77)
  const vmag = field(line, 103, 107)
  // 좌표나 등급이 없는 줄(신성·성단 등 옛 항목)은 건너뜀
  if (raH === '' || vmag === '') continue
  const mag = Number(vmag)
  if (mag > MAG_LIMIT) continue
  const ra =
    (Number(raH) +
      Number(field(line, 78, 79)) / 60 +
      Number(field(line, 80, 83)) / 3600) *
    15
  const sign = field(line, 84, 84) === '-' ? -1 : 1
  const dec =
    sign *
    (Number(field(line, 85, 86)) +
      Number(field(line, 87, 88)) / 60 +
      Number(field(line, 89, 90)) / 3600)
  // 색지수가 없으면 흰 별(0.6, 태양 비슷)로
  const bvText = field(line, 110, 114)
  const bv = bvText === '' ? 0.6 : Number(bvText)
  stars.push({ ra, dec, mag, bv })
}

// 밝은 별부터: 화면이 별 수를 줄일 때 앞에서부터 쓰면 됨
stars.sort((a, b) => a.mag - b.mag)

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const buf = Buffer.alloc(stars.length * 6)
stars.forEach((s, i) => {
  buf.writeUInt16LE(Math.round((s.ra / 360) * 65535) % 65536, i * 6)
  buf.writeInt16LE(Math.round((s.dec / 90) * 32767), i * 6 + 2)
  buf.writeUInt8(clamp(Math.round((s.mag + 2) * 25), 0, 255), i * 6 + 4)
  buf.writeUInt8(clamp(Math.round((s.bv + 0.5) * 100), 0, 255), i * 6 + 5)
})
fs.writeFileSync(output, buf)
console.log(`${output}: 별 ${stars.length}개 (${buf.length}바이트)`)
