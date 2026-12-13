// 3D 장면 전체를 조립하는 곳입니다: 지구(Planet), 지점 표식, 구조물 모형, 운항, 인구 이동, 위성·군사, 오늘의 지구, 조작기.
// 그리고 두 가지 중요한 일을 합니다.
// 1) 카메라 손잡이를 만들어 바깥(버튼·키보드)에 건넵니다.
// 2) "언제 다시 그릴지"를 정합니다. Canvas가 필요할 때만 그리는 방식이라, 누군가 다음 프레임을 요청(invalidate)해야 화면이 바뀝니다.
//
// 성능 원칙: 매 프레임 바뀌는 값은 React 상태로 두지 않습니다. useFrame 안에서 useWorld.getState()로 직접 읽고 three.js 객체를 직접 고칩니다.
// React 상태로 두면 초당 60번 컴포넌트를 다시 그려야 하기 때문입니다.

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Stars } from '@react-three/drei'
import { Vector3 } from 'three'
import { useShallow } from 'zustand/react/shallow'
import { GlobeControls } from './GlobeControls'
import type { GlobeControlsHandle } from './GlobeControls'
import { Planet } from './Planet'
import { Plumes } from './Plumes'
import type { PlumeInput } from '../../model/planet'
import { ALL_SITES, getSite } from '../../model/site/data'
import { SiteMarkers } from './SiteMarkers'
import type { MarkerTone } from './SiteMarkers'
import { StructureModels } from './StructureModels'
import { Traffic } from './Traffic'
import { TodayLayer } from './TodayLayer'
import { MigrationLayer } from './MigrationLayer'
import { MilitaryLayer } from './MilitaryLayer'
import { ExerciseLayer } from './ExerciseLayer'
import { findUnit, unitDirection } from '../../model/military/catalog'
import { militaryClock, useMilitary } from '../../model/military/store'
import { useToday } from '../../model/today/store'
import { kpAurora } from '../../model/today/today'
import { cityStates } from '../../model/world/selectors'
import { useWorld } from '../../model/world/store'
import { useWorldSampled } from '../../model/world/sampled'
import type { CityState } from '../../model/world/types'
import { distanceKm, latLonToVector3, vector3ToLatLon } from '@/shared/lib'
import type { Vec3 } from '@/shared/lib'
import { buildFrame } from '../../model/frame'
import type { FrameClock } from '../../model/frame'
import { MAX_DISTANCE, MIN_DISTANCE, orbitPosition } from '../../model/camera'
import type { CameraApi } from '../../model/camera'
import { nextFrameDelay, renderMode, transientUntil } from '../../model/render'

// 밤하늘(실제 별·은하수·태양 빛무리·달)은 따로 받는 코드 조각. 3D 묶음 예산에 넣지 않고 지구가 보인 뒤에 받습니다
const SkyLayer = lazy(() =>
  import('./SkyLayer').then((module) => ({ default: module.SkyLayer })),
)

// 계산용 임시 벡터. 프레임마다 new Vector3()을 하면 쓰레기 수집(GC) 때문에 화면이 끊길 수 있어 모듈에 두 개를 두고 다시 씁니다
const scratchDir = new Vector3()
const scratchGoal = new Vector3()

/** 도시의 침수 상태 → 표식의 색 분위기 */
const TONE_BY_STATE: Record<CityState, MarkerTone> = {
  safe: 'normal',
  'at-risk': 'warn',
  protected: 'protected',
  flooded: 'danger',
}

/** GlobeScene이 받는 값 */
interface GlobeSceneProps {
  apiRef: React.RefObject<CameraApi | null>
  autoRotate: boolean
  showClouds: boolean
  showMarkers: boolean
  /** 항공·선박 운항 */
  showTraffic: boolean
  /** 인구 이동 흐름 */
  showMigration?: boolean
  reducedMotion: boolean
  /** 별 배경 (정지 이미지를 찍을 때는 끔) */
  showStars?: boolean
  /** 지구가 처음 보이게 되면 */
  onReady?: () => void
}

/** 3D 장면 */
export function GlobeScene({
  apiRef,
  autoRotate,
  showClouds,
  showMarkers,
  showTraffic,
  showMigration = false,
  reducedMotion,
  showStars = true,
  onReady,
}: GlobeSceneProps) {
  const camera = useThree((s) => s.camera)
  // 조작기의 손잡이(조작 중인지 물어보고, 카메라를 옮긴 뒤 갱신을 부탁하는 데 씀)
  const controlsRef = useRef<GlobeControlsHandle>(null)
  const invalidate = useThree((s) => s.invalidate)
  // frameTimer: 다음 프레임을 요청하려고 건 타이머. goal: 카메라가 향해 가는 목표 위치(없으면 null).
  // clock: 구름 흐름 등 프레임 사이에 이어 가는 값. plumesRef: 이번 프레임의 분출 기둥 목록.
  // 모두 "바뀌어도 다시 그릴 필요가 없는 값"이라 useRef에 둡니다
  const frameTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const goal = useRef<Vector3 | null>(null)
  const clock = useRef<FrameClock>({ cloudOffset: 0, lastTime: 0 })
  const plumesRef = useRef<PlumeInput[]>([])

  const todayEnabled = useToday((s) => s.enabled)
  const todayData = useToday((s) => s.data)
  const todayFocus = useToday((s) => s.focusTick)
  const militaryOn = useMilitary((s) => s.enabled)
  const exerciseOn = useMilitary(
    (s) => s.exercises.korea || s.exercises.pacific,
  )
  // 위성·군사 모형은 지구가 화면에 보인 "뒤에" 올립니다. 첫 화면에서 셰이더 컴파일·텍스처 올리기와 겹치면 지구가 늦게 뜹니다
  const [planetReady, setPlanetReady] = useState(false)
  const handleReady = useCallback(() => {
    setPlanetReady(true)
    onReady?.()
  }, [onReady])
  // 실제 별을 다 받아 그리면 임시 별 배경(무작위 점)을 끔. 그 전에는 하늘이 비지 않게 임시 별을 보여 줌
  const [starsReady, setStarsReady] = useState(false)
  const handleStarsReady = useCallback(() => setStarsReady(true), [])
  const militaryFocus = useMilitary((s) => s.focusTick)
  // 패널과 같은 "솎아 낸 상태"에서 필요한 값만 고릅니다. 고른 지점, 구조물, 가동 중인 구조물 id, 지점별 표식 색
  const selectedSiteId = useWorldSampled((s) => s.selectedSiteId)
  const select = useWorldSampled((s) => s.select)
  const structures = useWorldSampled((s) => s.structures)
  // useShallow: 선택자가 매번 새 배열을 만들어도 "안의 값이 같으면" 같은 것으로 봐서 다시 그리지 않게 합니다
  const activeIds = useWorldSampled(
    useShallow((s) =>
      s.structures.filter((x) => s.year >= x.completeYear).map((x) => x.id),
    ),
  )
  const tones = useWorldSampled(
    useShallow((s) => {
      const states = cityStates(s)
      const out: Record<string, MarkerTone> = {}
      for (const [id, state] of Object.entries(states))
        out[id] = TONE_BY_STATE[state]
      // 최근 3년 안에 분화한 화산은 위험 색으로
      for (const e of s.eruptions)
        if (s.year - e.year < 3) out[e.volcanoId] = 'danger'
      return out
    }),
  )

  // 카메라 손잡이를 만들어 apiRef에 넣습니다(버튼·키보드가 씀). 카메라를 바로 옮기지 않고 "목표 위치(goal)"만 정하면, 아래 useFrame이 부드럽게 옮깁니다.
  // ref는 화면 밖의 값이라 이펙트에서 넣고, 정리할 때 null로 되돌립니다
  useEffect(() => {
    apiRef.current = {
      rotate: (dTheta, dPhi) => {
        // 이미 움직이는 중이면 "지금 목표"를 기준으로 더 돌립니다(버튼을 연달아 눌러도 누른 만큼 다 돎)
        const from = goal.current ?? camera.position
        goal.current = new Vector3(
          ...orbitPosition([from.x, from.y, from.z], dTheta, dPhi),
        )
        invalidate()
      },
      zoom: (factor) => {
        const from = goal.current ?? camera.position
        goal.current = new Vector3(
          ...orbitPosition([from.x, from.y, from.z], 0, 0, factor),
        )
        invalidate()
      },
      focus: (direction) => {
        const distance = Math.min(camera.position.length(), 3)
        goal.current = new Vector3(...direction)
          .normalize()
          .multiplyScalar(Math.max(distance, 2.2))
        invalidate()
      },
    }
    return () => {
      apiRef.current = null
    }
  }, [apiRef, camera, invalidate])

  // 지점을 고르면 그쪽으로 카메라를 돌림
  useEffect(() => {
    const site = selectedSiteId ? getSite(selectedSiteId) : undefined
    if (site) apiRef.current?.focus(latLonToVector3(site))
  }, [selectedSiteId, apiRef])

  // 오늘의 지구에서 지진을 고르면 그쪽으로. focusTick이 0이면 아직 고른 적이 없는 것.
  // 지진 id는 이펙트 안에서 getState()로 읽습니다: 같은 지진을 다시 골라도(값은 같아도 tick이 늘어) 실행되게 하려는 것
  useEffect(() => {
    if (todayFocus === 0) return
    const { data, focusId } = useToday.getState()
    const quake = data?.quakes.find((q) => q.id === focusId)
    if (quake) apiRef.current?.focus(latLonToVector3(quake))
  }, [todayFocus, apiRef])

  // 위성·편대·함대를 고르면 "지금 있는 쪽"으로
  useEffect(() => {
    if (militaryFocus === 0) return
    const unit = findUnit(useMilitary.getState().selectedId)
    if (unit) apiRef.current?.focus(unitDirection(unit, militaryClock.t))
  }, [militaryFocus, apiRef])

  // 카메라를 목표 위치로 부드럽게 옮깁니다(매 프레임)
  useFrame((_, delta) => {
    const target = goal.current
    // step: 이번 프레임에 목표까지 남은 거리의 몇 %를 갈지. 1 − e^(−4·delta)는 프레임 간격이 달라도 같은 빠르기가 되게 하는 식입니다.
    // 동작 줄이기면 1(한 번에 도착)
    if (!target) return
    const step = reducedMotion ? 1 : 1 - Math.exp(-delta * 4)
    // 위치를 직선으로 섞으면 지구 속을 지나가므로, 방향(구면 위)과 거리(반지름)를 따로 섞습니다
    const distance = camera.position.length()
    const newDistance = distance + (target.length() - distance) * step
    const newDir = scratchDir
      .copy(camera.position)
      .normalize()
      .lerp(scratchGoal.copy(target).normalize(), step)
      .normalize()
    camera.position.copy(newDir.multiplyScalar(newDistance))
    camera.lookAt(0, 0, 0)
    controlsRef.current?.update()
    // 목표에 거의 닿았으면 끝(goal을 비워 더는 그리기를 요청하지 않게)
    if (camera.position.distanceTo(target) < 0.002) goal.current = null
  })

  // ── 필요할 때만 그리기 ──
  // 세계 상태나 군사 상태가 바뀌면 다시 그리기를 요청합니다. zustand의 subscribe는 "구독을 푸는 함수"를 돌려주므로,
  // 그것을 그대로 이펙트의 정리 함수로 돌려줍니다(화살표 함수가 값을 바로 돌려주는 모양)
  useEffect(() => useWorld.subscribe(() => invalidate()), [invalidate])
  useEffect(() => useMilitary.subscribe(() => invalidate()), [invalidate])
  // 보기 설정(자동 회전, 구름, 표식, 운항 등)이 바뀌어도 한 번 다시 그림
  useEffect(() => {
    invalidate()
  }, [
    autoRotate,
    reducedMotion,
    showClouds,
    showMarkers,
    showTraffic,
    invalidate,
  ])
  // 컴포넌트가 사라질 때 걸어 둔 타이머를 지움
  useEffect(() => () => clearTimeout(frameTimer.current), [])
  // 프레임을 그린 "뒤"에 다음 프레임이 필요한지 정합니다(model/render.ts의 규칙):
  // 재생·조작·카메라 이동·재해 효과 중이면 바로 다음 프레임, 느린 움직임만 있으면 약 1/30초 뒤, 아무것도 없으면 요청하지 않고 쉽니다
  useFrame((state) => {
    clearTimeout(frameTimer.current)
    const world = useWorld.getState()
    const delay = nextFrameDelay(
      renderMode({
        running: world.running,
        interacting: controlsRef.current?.isActive() ?? false,
        cameraMoving: goal.current !== null,
        transient: performance.now() < transientUntil(world),
        autoRotate,
        ambientMotion: !reducedMotion,
      }),
    )
    if (delay === 0) state.invalidate()
    else if (delay !== null)
      frameTimer.current = setTimeout(() => state.invalidate(), delay)
  })

  // 이번 프레임에 지구 셰이더로 넘길 값을 만듭니다(Planet이 매 프레임 부름)
  const readFrame = useCallback((elapsed: number) => {
    const frame = buildFrame(
      useWorld.getState(),
      performance.now(),
      clock.current,
      elapsed,
    )
    plumesRef.current = frame.plumes
    // 오늘의 지구가 켜져 있으면 지금 Kp에 맞는 실제 오로라를 그립니다. 더 센 가상 태양 폭풍이 있으면 그쪽을 씁니다
    const today = useToday.getState()
    const kp = today.enabled ? today.data?.kp.at(-1) : undefined
    if (kp) {
      const real = kpAurora(kp.kp)
      if (real.strength > frame.aurora.strength) frame.aurora = real
    }
    return frame
  }, [])

  // 지구 표면을 클릭했을 때: 클릭한 곳에서 400km 안의 가장 가까운 지점을 고릅니다
  const onSurfaceClick = useCallback(
    (point: Vec3) => {
      const at = vector3ToLatLon(point)
      let best: { id: string; d: number } | null = null
      for (const site of ALL_SITES) {
        const d = distanceKm(at, site)
        if (d < 400 && (!best || d < best.d)) best = { id: site.id, d }
      }
      if (best) select(best.id)
    },
    [select],
  )

  return (
    <>
      {/* 배경색(검정). attach="background"는 장면의 배경 속성에 붙인다는 뜻입니다 */}
      <color attach="background" args={['#000000']} />
      {/* 임시 별 배경. 실제 별이 뜨면 끄고, 정지 이미지를 찍을 때는 하늘을 통째로 끕니다 */}
      {showStars && !starsReady ? (
        <Stars
          radius={60}
          depth={40}
          count={3000}
          factor={3}
          saturation={0}
          fade
          speed={reducedMotion ? 0 : 0.4}
        />
      ) : null}
      {showStars && planetReady ? (
        <Suspense fallback={null}>
          <SkyLayer onStarsReady={handleStarsReady} />
        </Suspense>
      ) : null}
      {/* 지구와 분출 기둥. 텍스처를 받는 동안은 아무것도 그리지 않습니다(Suspense의 fallback이 null) */}
      <Suspense fallback={null}>
        <Planet
          readFrame={readFrame}
          showClouds={showClouds}
          onSurfaceClick={onSurfaceClick}
          onReady={handleReady}
        />
        <PlumeLayer plumesRef={plumesRef} />
      </Suspense>
      {showMarkers ? (
        <SiteMarkers
          sites={ALL_SITES}
          selectedId={selectedSiteId}
          tones={tones}
          onSelect={select}
        />
      ) : null}
      {/* 구조물 모형 */}
      <StructureModels
        structures={structures}
        activeIds={activeIds}
        locate={getSite}
      />
      {showTraffic ? <Traffic reducedMotion={reducedMotion} /> : null}
      {showMigration ? <MigrationLayer reducedMotion={reducedMotion} /> : null}
      {militaryOn && planetReady ? (
        <MilitaryLayer reducedMotion={reducedMotion} />
      ) : null}
      {militaryOn && planetReady && exerciseOn ? (
        <ExerciseLayer reducedMotion={reducedMotion} />
      ) : null}
      {todayEnabled && todayData ? (
        <TodayLayer
          // key에 지진 수를 넣어, 수가 바뀌면 컴포넌트를 새로 만듭니다(인스턴스 메시는 개수를 나중에 늘릴 수 없음)
          key={todayData.quakes.length}
          quakes={todayData.quakes}
          now={Date.parse(todayData.fetchedAt)}
        />
      ) : null}
      {/* 조작기. 사용자가 끌기 시작하면 버튼으로 정한 목표를 버립니다(사용자의 손이 우선) */}
      <GlobeControls
        ref={controlsRef}
        enableDamping={!reducedMotion}
        dampingFactor={0.08}
        rotateSpeed={0.45}
        zoomSpeed={0.6}
        minDistance={MIN_DISTANCE}
        maxDistance={MAX_DISTANCE}
        autoRotate={autoRotate}
        autoRotateSpeed={0.35}
        onStart={() => {
          goal.current = null
        }}
      />
    </>
  )
}

/**
 * 분출 기둥 층. 기둥은 매 프레임 나이가 바뀌어 다시 그려야 하지만, 분출이 없을 때까지 매 프레임 다시 그릴 필요는 없습니다.
 * 그래서 "기둥이 있거나, 방금까지 있었을 때"만 상태를 바꿔 다시 그립니다
 */
function PlumeLayer({
  plumesRef,
}: {
  plumesRef: React.RefObject<PlumeInput[]>
}) {
  const [plumes, setPlumes] = useState<PlumeInput[]>([])
  useFrame(() => {
    const next = plumesRef.current
    if (next.length > 0 || plumes.length > 0) setPlumes(next)
  })
  return <Plumes plumes={plumes} />
}
