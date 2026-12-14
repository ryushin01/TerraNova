// 지구 표면 위의 지점 표식입니다(도시, 화산, 해구 등). 종류마다 모양이 다르고, 상태에 따라 색이 바뀝니다.
// 누르면 그 지점이 선택되고, 올리거나 선택하면 이름표가 뜹니다.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Html } from '@react-three/drei'
import { Color, Matrix4, Quaternion, Vector3 } from 'three'
import type { InstancedMesh } from 'three'
import { useThree } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import { latLonToVector3 } from '@/shared/lib'
import type { Site, SiteKind } from '../../model/site/types'
import { siteName } from '../../model/text'
import { useLocale } from '@/shared/i18n'

/** 표식의 색 분위기: 보통 · 안전 · 주의 · 위험 · 지켜짐 */
export type MarkerTone = 'normal' | 'safe' | 'warn' | 'danger' | 'protected'

/** 분위기별 색 */
const TONE_COLOR: Record<MarkerTone, string> = {
  normal: '#daf2ff',
  safe: '#3ddc97',
  warn: '#fc6a18',
  danger: '#ff4d4d',
  protected: '#00a1ff',
}

/** 위쪽(y축). 표식을 지표의 바깥 방향으로 세울 때 기준으로 씁니다 */
const UP = new Vector3(0, 1, 0)

/**
 * 지점 종류별 도형: 도시는 정육면체, 화산은 원뿔, 해구는 고리, 해협은 팔면체, 빙하는 사면체, 지역은 납작한 육각 기둥, 바다는 구, 단층은 길쭉한 막대.
 * 색만으로 구별하지 않고 모양으로도 구별합니다(색을 잘 못 보는 사람도 알 수 있게).
 * 크기가 바뀌지 않는 도형이라 args로 넘겨도 됩니다
 */
function Shape({ kind }: { kind: SiteKind }) {
  switch (kind) {
    case 'city':
      return <boxGeometry args={[0.012, 0.012, 0.012]} />
    case 'volcano':
      return <coneGeometry args={[0.011, 0.026, 12]} />
    case 'trench':
      return <torusGeometry args={[0.014, 0.0028, 6, 20]} />
    case 'strait':
      return <octahedronGeometry args={[0.013]} />
    case 'glacier':
      return <tetrahedronGeometry args={[0.014]} />
    case 'region':
      return <cylinderGeometry args={[0.014, 0.014, 0.003, 6]} />
    case 'ocean':
      return <sphereGeometry args={[0.008, 10, 8]} />
    case 'fault':
      return <boxGeometry args={[0.026, 0.004, 0.006]} />
  }
}

/** 지표 위에 놓을 자리와 회전까지 계산해 둔 지점 */
interface Placed {
  site: Site
  position: readonly [number, number, number]
  quaternion: Quaternion
}

// 인스턴스 행렬·색을 채울 때 다시 쓰는 임시 값(지점마다 새로 만들지 않음)
const scratchMatrix = new Matrix4()
const scratchPosition = new Vector3()
const scratchScale = new Vector3()
const scratchColor = new Color()

/**
 * 같은 종류의 표식을 메시 하나로 묶어 그립니다(인스턴스 메시). 지점마다 메시를 두면 지점 수만큼 그리기 호출(draw call)이 생기는데,
 * 모양이 같은 것끼리 묶으면 종류 수만큼만 생깁니다. 자리·회전·크기는 인스턴스 행렬에, 색은 인스턴스 색에 넣습니다.
 * 어느 표식을 눌렀는지는 이벤트의 instanceId(묶음 안의 차례)로 압니다
 */
function KindMarkers({
  kind,
  items,
  selectedId,
  hoverId,
  tones,
  onSelect,
  onHover,
}: {
  kind: SiteKind
  items: Placed[]
  selectedId: string | null
  hoverId: string | null
  tones: Partial<Record<string, MarkerTone>>
  onSelect?: (id: string) => void
  onHover: (id: string | null, leftId?: string) => void
}) {
  const ref = useRef<InstancedMesh>(null)

  // 선택·올림·상태가 바뀌면 인스턴스 행렬과 색을 다시 씁니다. 화면에 그리기 전에 맞추려고 useLayoutEffect를 씁니다
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    items.forEach(({ site, position, quaternion }, index) => {
      const selected = site.id === selectedId
      const scale = selected ? 1.8 : site.id === hoverId ? 1.4 : 1
      scratchMatrix.compose(
        scratchPosition.set(...position),
        quaternion,
        scratchScale.setScalar(scale),
      )
      mesh.setMatrixAt(index, scratchMatrix)
      const tone = tones[site.id] ?? 'normal'
      mesh.setColorAt(
        index,
        scratchColor.set(selected ? '#00a1ff' : TONE_COLOR[tone]),
      )
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    // 화면 밖 판정과 마우스 판정이 새 자리·크기를 따르게 경계를 다시 계산
    mesh.computeBoundingSphere()
  }, [items, selectedId, hoverId, tones])

  // 이벤트가 가리키는 인스턴스의 지점 id
  const idOf = (instanceId: number | undefined) =>
    instanceId === undefined ? undefined : items[instanceId]?.site.id

  return (
    <instancedMesh
      ref={ref}
      // 지오메트리·재질은 아래 자식으로 넣고, 개수만 정합니다(개수가 바뀌면 메시를 새로 만듦)
      args={[undefined, undefined, items.length]}
      name={`markers-${kind}`}
      // stopPropagation: 이 클릭이 뒤의 지구(표면 클릭 → 가까운 지점 선택)까지 전달되지 않게 막음
      onClick={(event: ThreeEvent<MouseEvent>) => {
        event.stopPropagation()
        const id = idOf(event.instanceId)
        if (id) onSelect?.(id)
      }}
      // 올렸을 때: 커지고 손 모양 커서. 3D 물체에는 CSS의 hover가 없어 커서를 직접 바꿉니다
      onPointerOver={(event: ThreeEvent<PointerEvent>) => {
        event.stopPropagation()
        const id = idOf(event.instanceId)
        if (id) onHover(id)
      }}
      // 내렸을 때: 지금 올려 둔 것이 이 지점일 때만 지움(다른 지점으로 바로 옮겨 간 경우 그쪽 표시를 지우지 않게)
      onPointerOut={(event: ThreeEvent<PointerEvent>) => {
        onHover(null, idOf(event.instanceId))
      }}
    >
      <Shape kind={kind} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  )
}

/** SiteMarkers가 받는 값 */
interface SiteMarkersProps {
  sites: Site[]
  selectedId: string | null
  tones?: Partial<Record<string, MarkerTone>>
  onSelect?: (id: string) => void
}

/** 지점 표식들. 지구 뒤쪽의 표식은 지구에 가려 저절로 안 보입니다(깊이 판정) */
export function SiteMarkers({
  sites,
  selectedId,
  tones = {},
  onSelect,
}: SiteMarkersProps) {
  // 마우스가 올라가 있는 지점
  const [hoverId, setHoverId] = useState<string | null>(null)
  const locale = useLocale((st) => st.locale)
  // 이름표(drei의 Html)는 캔버스의 "이벤트 연결 요소"에 붙습니다. 그 요소가 연결되기 전에 이름표를 그리면(처음부터 고른 지점이 있는 공유 링크 등)
  // 붙을 곳이 나중에 바뀌어 이름표의 뿌리를 그리는 도중에 다시 만들게 되고, 개발 빌드에서는 내용이 사라집니다. 그래서 연결된 뒤에만 그립니다
  const connected = useThree((st) => Boolean(st.events.connected))

  // 지점마다 놓을 자리와 회전을 미리 계산해 둡니다(지점 목록이 바뀔 때만). 지표에서 0.6% 띄워 지표에 묻히지 않게 합니다
  const placed = useMemo<Placed[]>(
    () =>
      sites.map((site) => {
        const [x, y, z] = latLonToVector3(site, 1.006)
        const normal = new Vector3(x, y, z).normalize()
        const quaternion = new Quaternion().setFromUnitVectors(UP, normal)
        return { site, position: [x, y, z] as const, quaternion }
      }),
    [sites],
  )

  // 종류별로 묶음(묶음 하나가 인스턴스 메시 하나)
  const byKind = useMemo(() => {
    const groups = new Map<SiteKind, Placed[]>()
    for (const item of placed) {
      const list = groups.get(item.site.kind)
      if (list) list.push(item)
      else groups.set(item.site.kind, [item])
    }
    return [...groups]
  }, [placed])

  // 올림·내림: 올리면 그 지점을, 내리면 지금 올려 둔 것이 떠난 지점일 때만 지움
  const handleHover = (id: string | null, leftId?: string) => {
    if (id) {
      setHoverId(id)
      document.body.style.cursor = 'pointer'
    } else {
      setHoverId((current) => (current === leftId ? null : current))
      document.body.style.cursor = ''
    }
  }

  // 정리: 표식 위에 마우스가 있는 채로 표식을 끄거나 지구가 사라지면 손 모양 커서가 남으므로, 사라질 때 커서를 되돌립니다
  useEffect(
    () => () => {
      document.body.style.cursor = ''
    },
    [],
  )

  // 이름표를 보여 줄 지점: 올려 둔 지점이 먼저, 없으면 선택한 지점
  const labelId = connected ? (hoverId ?? selectedId) : null

  return (
    <group>
      {/* 표식들: 종류별 인스턴스 메시 */}
      {byKind.map(([kind, items]) => (
        <KindMarkers
          key={kind}
          kind={kind}
          items={items}
          selectedId={selectedId}
          hoverId={hoverId}
          tones={tones}
          onSelect={onSelect}
          onHover={handleHover}
        />
      ))}
      {/* 이름표: 3D 위치에 붙어 다니는 HTML 글. 화면에만 보이는 꾸밈이라 낭독기에서는 숨깁니다(같은 정보는 지점 정보 카드와 "지점으로 이동" 목록에 있음) */}
      {labelId
        ? placed
            .filter(({ site }) => site.id === labelId)
            .map(({ site, position }) => (
              <Html
                key={site.id}
                position={position}
                center={false}
                zIndexRange={[20, 0]}
                occlude={false}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none ml-3 -mt-3 whitespace-nowrap rounded-xs border border-line-strong bg-panel px-2 py-1 font-display text-xs font-semibold uppercase tracking-[0.04em] text-ice"
                >
                  {siteName(site, locale)}
                </div>
              </Html>
            ))
        : null}
    </group>
  )
}
