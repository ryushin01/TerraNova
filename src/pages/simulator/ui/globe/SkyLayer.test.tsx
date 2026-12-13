// SkyLayer.tsx의 테스트입니다. 검사하는 주제: 실제 별을 받아 하늘에 놓고, 하늘을 날짜에 맞게 돌리고, 빠른 재생에서는 멈추는지.
// @react-three/test-renderer로 WebGL 없이 장면 객체를 만들어 위치·회전을 봅니다(실제 픽셀은 스토리 테스트가 봄).

import ReactThreeTestRenderer from '@react-three/test-renderer'
import { Group, Points, Sprite } from 'three'
import { buildSky, sunYearOf } from '../../model/frame'
import { useWorld } from '../../model/world/store'
import { latLonToVector3, subsolarPoint } from '@/shared/lib'
import { SkyLayer } from './SkyLayer'

/** 별 두 개(시리우스, 북극성 근처)를 별 자료 형식으로 */
function starBytes() {
  const bytes = new Uint8Array(12)
  const view = new DataView(bytes.buffer)
  view.setUint16(0, Math.round((101.29 / 360) * 65535), true)
  view.setInt16(2, Math.round((-16.72 / 90) * 32767), true)
  bytes[4] = 13
  bytes[5] = 50
  view.setUint16(6, Math.round((37.95 / 360) * 65535), true)
  view.setInt16(8, Math.round((89.26 / 90) * 32767), true)
  bytes[10] = 100
  bytes[11] = 110
  return bytes
}

/** 이름으로 찾은 장면 객체(종류는 쓰는 곳에서 instanceof로 확인) */
function find(
  renderer: Awaited<ReturnType<typeof ReactThreeTestRenderer.create>>,
  name: string,
): unknown {
  return renderer.scene.findByProps({ name }).instance
}

describe('SkyLayer', () => {
  beforeEach(() => {
    useWorld.getState().reset()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(starBytes())))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('실제 별을 받아 하늘에 놓고, 다 놓으면 장면에 알린다', async () => {
    const onStarsReady = vi.fn()
    const renderer = await ReactThreeTestRenderer.create(
      <SkyLayer onStarsReady={onStarsReady} />,
    )
    await vi.waitFor(() => expect(onStarsReady).toHaveBeenCalled())
    await ReactThreeTestRenderer.act(async () => {})
    const stars = find(renderer, 'stars')
    if (!(stars instanceof Points)) throw new Error('별이 없습니다')
    const position = stars.geometry.getAttribute('position')
    expect(position.count).toBe(2)
    // 별은 카메라가 갈 수 없는 먼 구 위에
    expect(
      Math.hypot(position.getX(0), position.getY(0), position.getZ(0)),
    ).toBeCloseTo(120, 0)
    await renderer.unmount()
  })

  it('하늘은 날짜의 회전각만큼 돌고 태양 빛무리는 태양 쪽에 있다', async () => {
    const renderer = await ReactThreeTestRenderer.create(<SkyLayer />)
    await renderer.advanceFrames(1, 0.016)
    const state = useWorld.getState()
    const sky = find(renderer, 'sky')
    if (!(sky instanceof Group)) throw new Error('하늘이 없습니다')
    expect(sky.rotation.y).toBeCloseTo((-buildSky(state).angle * Math.PI) / 180)
    const sun = find(renderer, 'sun-glow')
    if (!(sun instanceof Sprite)) throw new Error('태양 빛무리가 없습니다')
    const [x, y, z] = latLonToVector3(subsolarPoint(sunYearOf(state)))
    expect(sun.position.x / 100).toBeCloseTo(x)
    expect(sun.position.y / 100).toBeCloseTo(y)
    expect(sun.position.z / 100).toBeCloseTo(z)
    await renderer.unmount()
  })

  it('하루보다 빠른 재생에서는 하늘을 마지막 자리에 멈춘다', async () => {
    useWorld.getState().setSpeed('decade')
    const renderer = await ReactThreeTestRenderer.create(<SkyLayer />)
    await renderer.advanceFrames(1, 0.016)
    const sky = find(renderer, 'sky')
    if (!(sky instanceof Group)) throw new Error('하늘이 없습니다')
    const before = sky.rotation.y
    // 반년이 지나도(실제라면 하늘이 반 바퀴 돎) 그대로
    useWorld.setState({ year: useWorld.getState().year + 0.5 })
    await renderer.advanceFrames(1, 0.016)
    expect(sky.rotation.y).toBe(before)
    await renderer.unmount()
  })
})
