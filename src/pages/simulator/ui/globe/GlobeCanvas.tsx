// three.js를 쓰는 부분의 입구입니다. 이 파일부터 아래(GlobeScene, Planet 등)는 별도의 묶음(3D 묶음)으로 떼어져 필요할 때 받습니다.
//
// React Three Fiber(R3F): three.js의 3D 물체를 JSX로 쓰게 해 주는 라이브러리. <Canvas> 안에서는 <mesh>, <group> 같은 태그가
// DOM 요소가 아니라 three.js 객체가 됩니다. 그래서 Canvas "안"의 컴포넌트와 "밖"의 컴포넌트는 서로 다른 세계에 삽니다
// (안에서는 div를 못 쓰고, 밖에서는 useFrame 같은 3D 훅을 못 씀).

import { useEffect } from 'react'
import type { RefObject } from 'react'
import { Canvas } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import { latLonToVector3 } from '@/shared/lib'
import type { CameraApi } from '../../model/camera'
import { useT } from '../i18n'
import { GlobeScene } from './GlobeScene'
import { preloadPlanet } from './Planet'

/** 3D를 그리기 전에 텍스처를 미리 받아 둡니다. 뷰포트가 이 묶음을 미리 불러올 때 부릅니다 */
export function preloadGlobe() {
  preloadPlanet()
}

/**
 * 처음 카메라: 동아시아 상공에서 지구를 봅니다(정지 이미지도 같은 시점에서 찍음).
 * fov는 시야각(도), near·far는 이 거리 범위 안의 물체만 그린다는 뜻입니다
 */
const CAMERA = {
  position: latLonToVector3({ lat: 25, lon: 128 }, 3.7),
  fov: 40,
  near: 0.05,
  far: 200,
}

/** GlobeCanvas가 받는 값. apiRef는 카메라 손잡이를 넣어 줄 상자(뷰포트가 만들어 넘김) */
export interface GlobeCanvasProps {
  apiRef: RefObject<CameraApi | null>
  autoRotate: boolean
  showClouds: boolean
  showMarkers: boolean
  showTraffic: boolean
  /** 인구 이동 흐름 */
  showMigration: boolean
  reducedMotion: boolean
  showStars?: boolean
  /** 텍스처 내려받기 진행률(%). 내려받는 중이 아니면 null */
  onProgress?: (percent: number | null) => void
  /** 지구가 처음 보이게 되면 */
  onReady?: () => void
}

/** 3D 캔버스. onProgress만 여기서 쓰고, 나머지 값은 그대로 GlobeScene에 넘깁니다({ onProgress, ...scene }은 "하나만 꺼내고 나머지는 scene으로 모음") */
export function GlobeCanvas({ onProgress, ...scene }: GlobeCanvasProps) {
  const { t } = useT()
  return (
    <>
      {/*
        frameloop="demand": 매 화면 갱신마다 그리지 않고 "요청이 있을 때만" 그립니다. 언제 요청할지는 GlobeScene이 정합니다(model/render.ts).
        dpr={[1, 1.75]}: 화면 배율을 1~1.75로 제한. 고해상도 화면(배율 3)에서 그대로 그리면 픽셀 수가 9배라 느려집니다.
        fallback: WebGL을 쓸 수 없을 때 대신 보여 줄 내용
      */}
      <Canvas
        camera={CAMERA}
        frameloop="demand"
        dpr={[1, 1.75]}
        gl={{ antialias: true }}
        fallback={
          <p className="p-6 text-sm text-muted">{t('globe.noWebgl')}</p>
        }
      >
        <GlobeScene {...scene} />
      </Canvas>
      {/* 텍스처 내려받기 진행률을 바깥에 알려 주는, 아무것도 그리지 않는 컴포넌트 */}
      {onProgress ? <ProgressReporter onProgress={onProgress} /> : null}
    </>
  )
}

/** 진행률 알림. drei의 useProgress가 three.js 로더의 진행 상황을 알려 줍니다 */
function ProgressReporter({
  onProgress,
}: {
  onProgress: (percent: number | null) => void
}) {
  const { active, progress } = useProgress()
  // 내려받는 중이면 퍼센트를, 아니면 null을 부모에게 알림. 부모의 상태를 바꾸는 일이라 이펙트에서 합니다
  useEffect(() => {
    onProgress(active ? Math.round(progress) : null)
  }, [active, progress, onProgress])
  return null
}
