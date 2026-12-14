// SiteMarkers.tsx의 테스트입니다. 검사하는 주제: SiteMarkers.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 3D 장면 검사: @react-three/test-renderer는 WebGL 없이 three.js 장면을 "객체 나무"로 만들어 줍니다. 화면을 그리지 않고도 "어떤 물체가 어디에 놓였는지"를 확인할 수 있습니다(실제 픽셀은 스토리 테스트와 E2E가 봄).
// 모듈 가짜(vi.mock): 무거운 의존 모듈(3D 묶음 등)을 가짜로 바꿔, 검사하려는 부분만 따로 떼어 봅니다.
// 가짜 함수(vi.fn): 콜백 자리에 넣어 불린 횟수와 인자를 확인합니다.
// 상태 저장소: zustand 저장소는 컴포넌트 밖에서도 getState·setState로 다룰 수 있어, 원하는 상태를 미리 만들어 놓고 검사합니다. 파일마다 따로 도는 환경이라 다른 테스트 파일의 상태와 섞이지 않습니다.
// toBeCloseTo: 소수 계산은 오차가 있어(0.1 + 0.2 ≠ 0.3) 정확히 같은지가 아니라 "충분히 가까운지"를 봅니다.

import ReactThreeTestRenderer from '@react-three/test-renderer'
import { useLayoutEffect } from 'react'
import type { ReactElement } from 'react'
import { useThree } from '@react-three/fiber'
import { Color, Matrix4, Quaternion, Vector3 } from 'three'
import type { InstancedMesh } from 'three'
import { useLocale } from '@/shared/i18n'
import { getSite } from '../../model/site/data'
import type { Site } from '../../model/site/types'
import { SiteMarkers } from './SiteMarkers'

// drei Html은 DOM을 캔버스 밖에 그리므로, 테스트에서는 이름표 글자만 장면에 남김
vi.mock('@react-three/drei', () => ({
  Html: ({ children }: { children: ReactElement<{ children: string }> }) => (
    <group name="label" userData={{ text: children.props.children }} />
  ),
}))

// 도시 둘(같은 묶음의 첫째·둘째), 화산 하나, 해구 하나
const sites = ['tokyo', 'baekdu', 'japan-trench', 'seoul'].map(
  (id) => getSite(id) as Site,
)

/** 브라우저의 Canvas처럼 DOM 이벤트가 연결된 상태로 만듦 (테스트 렌더러는 연결하지 않음) */
function ConnectEvents() {
  const set = useThree((state) => state.set)
  useLayoutEffect(() => {
    set((state) => ({
      events: { ...state.events, connected: document.createElement('div') },
    }))
  }, [set])
  return null
}

async function setup(
  props: Partial<Parameters<typeof SiteMarkers>[0]> = {},
  connected = true,
) {
  const onSelect = vi.fn()
  const renderer = await ReactThreeTestRenderer.create(
    <>
      {connected ? <ConnectEvents /> : null}
      <SiteMarkers
        sites={sites}
        selectedId={null}
        onSelect={onSelect}
        {...props}
      />
    </>,
  )
  // 종류별로 묶어 그리는 인스턴스 메시들
  const meshes = () =>
    renderer.scene.findAll(
      (node) => 'isInstancedMesh' in node.instance && node.type === 'Mesh',
    )
  // 지점 하나의 표식: 어느 묶음의 몇 번째인지와 그 자리·크기·색
  const marker = (id: string) => {
    const site = sites.find((item) => item.id === id) as Site
    const node = meshes().find(
      (item) => item.instance.name === `markers-${site.kind}`,
    )
    if (!node) throw new Error(`${site.kind} 묶음이 없음`)
    const mesh = node.instance as InstancedMesh
    const index = sites
      .filter((item) => item.kind === site.kind)
      .findIndex((item) => item.id === id)
    const matrix = new Matrix4()
    mesh.getMatrixAt(index, matrix)
    const position = new Vector3()
    const scale = new Vector3()
    matrix.decompose(position, new Quaternion(), scale)
    const tint = new Color()
    mesh.getColorAt(index, tint)
    return { node, index, position, scale: scale.x, color: tint.getHexString() }
  }
  const label = () =>
    renderer.scene
      .findAll((node) => node.instance.name === 'label')
      .map((node) => node.instance.userData.text)
  return { renderer, onSelect, meshes, marker, label }
}

describe('SiteMarkers', () => {
  afterEach(() => {
    useLocale.setState({ locale: 'ko' })
    document.body.style.cursor = ''
  })

  it('지점마다 표시를 하나씩 지표면 바로 위에 놓는다', async () => {
    const { marker, label } = await setup()
    for (const site of sites)
      expect(marker(site.id).position.length()).toBeCloseTo(1.006)
    expect(label()).toEqual([])
  })

  it('종류가 같은 지점은 메시 하나로 묶어 그린다', async () => {
    // 지점마다 메시를 두면 지점 수(114곳)만큼 그리기 호출이 생김. 종류(8가지)별로 묶어 줄임
    const { meshes, renderer } = await setup()
    // 그리는 메시는 종류 수(도시·화산·해구)만큼뿐
    expect(renderer.scene.findAll((node) => node.type === 'Mesh')).toHaveLength(
      3,
    )
    expect(meshes().map((node) => node.instance.name)).toEqual([
      'markers-city',
      'markers-volcano',
      'markers-trench',
    ])
    expect((meshes()[0].instance as InstancedMesh).count).toBe(2)
  })

  it('고른 지점은 하늘색으로 크게 보이고 이름표가 붙는다', async () => {
    const { marker, label } = await setup({ selectedId: 'baekdu' })
    expect(marker('baekdu').color).toBe('00a1ff')
    expect(marker('baekdu').scale).toBeCloseTo(1.8)
    expect(marker('tokyo').scale).toBeCloseTo(1)
    expect(label()).toEqual(['백두산'])
  })

  it('캔버스가 이벤트에 연결되기 전에는 이름표를 붙이지 않는다', async () => {
    // 연결 전에 붙이면 붙을 요소가 바뀌며 이름표를 렌더링 도중 다시 만들게 됨
    const { label } = await setup({ selectedId: 'baekdu' }, false)
    expect(label()).toEqual([])
  })

  it('상태에 따라 색이 다르다', async () => {
    const { marker } = await setup({
      tones: { tokyo: 'danger', 'japan-trench': 'protected' },
    })
    expect(marker('tokyo').color).toBe('ff4d4d')
    expect(marker('baekdu').color).toBe('daf2ff')
    expect(marker('seoul').color).toBe('daf2ff')
    expect(marker('japan-trench').color).toBe('00a1ff')
  })

  it('누르면 그 지점을 고른다', async () => {
    const { renderer, marker, onSelect } = await setup()
    // 같은 묶음의 둘째 도시: 묶음 안의 차례(instanceId)로 지점을 가려냄
    const seoul = marker('seoul')
    await renderer.fireEvent(seoul.node, 'click', { instanceId: seoul.index })
    expect(onSelect).toHaveBeenCalledWith('seoul')
    const trench = marker('japan-trench')
    await renderer.fireEvent(trench.node, 'click', {
      instanceId: trench.index,
    })
    expect(onSelect).toHaveBeenLastCalledWith('japan-trench')
  })

  it('마우스를 올리면 이름표와 손가락 커서가 나오고, 벗어나면 고른 지점으로 돌아간다', async () => {
    const { renderer, marker, label } = await setup({ selectedId: 'tokyo' })
    const { node, index } = marker('baekdu')
    await renderer.fireEvent(node, 'pointerOver', { instanceId: index })
    expect(label()).toEqual(['백두산'])
    expect(marker('baekdu').scale).toBeCloseTo(1.4)
    expect(document.body.style.cursor).toBe('pointer')
    await renderer.fireEvent(node, 'pointerOut', { instanceId: index })
    expect(label()).toEqual(['도쿄'])
    expect(marker('baekdu').scale).toBeCloseTo(1)
    expect(document.body.style.cursor).toBe('')
  })

  it('마우스를 올린 채 마커가 사라지면 커서를 되돌린다', async () => {
    const { renderer, marker } = await setup()
    const { node, index } = marker('tokyo')
    await renderer.fireEvent(node, 'pointerOver', { instanceId: index })
    expect(document.body.style.cursor).toBe('pointer')
    await renderer.unmount()
    expect(document.body.style.cursor).toBe('')
  })

  it('영어로 바꾸면 이름표도 영어다', async () => {
    useLocale.setState({ locale: 'en' })
    const { label } = await setup({ selectedId: 'baekdu' })
    expect(label()).toEqual(['Mount Paektu'])
  })
})
