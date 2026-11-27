import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import {
  AdditiveBlending,
  BackSide,
  ImageBitmapLoader,
  NoColorSpace,
  Texture,
  SRGBColorSpace,
  Vector2,
  Vector3,
  Vector4,
} from 'three'
import type { DirectionalLight, Group, ShaderMaterial } from 'three'
import type { RefObject } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import {
  DETAIL_PATCHES,
  TEXTURES,
  TEXTURES_SMALL,
  prefersSmallTextures,
} from '@/shared/config'
import { latLonToVector3, warmOfflineCache } from '@/shared/lib'
import type { Vec3 } from '@/shared/lib'
import {
  MAX_ASHES,
  MAX_DROUGHTS,
  MAX_FIRES,
  MAX_STORMS,
  MAX_WAVES,
} from '../../model/planet'
import type { PlanetFrame } from '../../model/planet'
import { GEOMAGNETIC_POLE } from '../../model/world/hazards'
import {
  atmosphereFragment,
  atmosphereVertex,
  cloudFragment,
  earthFragment,
  earthVertex,
} from '../../lib/shaders'

interface PlanetProps {
  /** 매 프레임 호출해 셰이더 값을 받습니다 (리렌더 없이 갱신) */
  readFrame: (elapsedSeconds: number) => PlanetFrame
  showClouds?: boolean
  /** 지구 표면을 눌렀을 때 그 지점의 위경도 */
  onSurfaceClick?: (point: Vec3) => void
  /** 셰이더 컴파일을 마치고 지구가 처음 보이게 되면 */
  onReady?: () => void
}

// 처음 불러올 때 한 번 정함 (도중에 바꾸면 텍스처를 다시 받아야 하므로)
const TEXTURE_SET = prefersSmallTextures() ? TEXTURES_SMALL : TEXTURES
const TEXTURE_URLS = [
  TEXTURE_SET.albedo,
  TEXTURE_SET.lights,
  TEXTURE_SET.elevation,
  TEXTURE_SET.clouds,
]

// 이미지 해석을 메인 스레드 밖(ImageBitmap)에서 처리해 첫 화면 멈춤을 줄입니다
const configureLoader = (loader: ImageBitmapLoader) => {
  loader.setOptions({
    imageOrientation: 'flipY',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  })
}

/** 지구를 그리는 데 쓰는 사이트 안 파일 (텍스처·육지 고도 격자·고도 패치). 오프라인 캐시에 넣는 목록 */
export const PLANET_FILES: readonly string[] = [
  ...TEXTURE_URLS,
  TEXTURES.landGrid,
  ...DETAIL_PATCHES.map((patch) => patch.url),
]

/**
 * 지구 텍스처를 미리 받아 해석해 둠 (지구를 그릴 때 같은 결과를 씀).
 * 지구를 그리기 전에 떠나도 다시 올 때 오프라인에서 그릴 수 있게, 지구에 쓰는 파일을 오프라인 캐시에도 넣음
 */
export function preloadPlanet() {
  useLoader.preload(ImageBitmapLoader, TEXTURE_URLS, configureLoader)
  void warmOfflineCache(PLANET_FILES)
}

/** 고도 패치 범위를 지구 텍스처 좌표(u: 경도, v: 위도)로 */
const DETAIL_RECTS = DETAIL_PATCHES.map(
  ({ bounds }) =>
    new Vector4(
      (bounds.west + 180) / 360,
      (bounds.south + 90) / 180,
      (bounds.east + 180) / 360,
      (bounds.north + 90) / 180,
    ),
)

/** 지자기 북극 방향 (오로라 띠의 중심) */
const MAG_POLE = new Vector3(...latLonToVector3(GEOMAGNETIC_POLE)).normalize()

/** 셰이더 컴파일 완료를 기다리는 최대 시간 */
export const COMPILE_TIMEOUT_MS = 4000

const vec4s = (n: number) => Array.from({ length: n }, () => new Vector4())
const zeros = (n: number) => Array.from({ length: n }, () => 0)

export function Planet({
  readFrame,
  showClouds = true,
  onSurfaceClick,
  onReady,
}: PlanetProps) {
  const bitmaps = useLoader(ImageBitmapLoader, TEXTURE_URLS, configureLoader)
  const [albedo, lights, elevation, clouds] = useMemo(
    () =>
      bitmaps.map((bitmap, i) => {
        const texture = new Texture(bitmap)
        texture.flipY = false
        // 색 텍스처만 sRGB, 고도·구름 양은 값 그대로
        texture.colorSpace = i < 2 ? SRGBColorSpace : NoColorSpace
        if (i === 0) texture.anisotropy = 8
        texture.needsUpdate = true
        return texture
      }),
    [bitmaps],
  )

  // 직접 만든 텍스처는 React Three Fiber가 해제하지 않으므로 지구가 사라질 때 GPU 메모리를 돌려줌
  // (원본 이미지는 useLoader 캐시가 들고 있어 다시 그리면 그대로 다시 올림)
  useEffect(
    () => () => {
      for (const texture of [albedo, lights, elevation, clouds])
        texture.dispose()
    },
    [albedo, lights, elevation, clouds],
  )

  const earthRef = useRef<ShaderMaterial>(null)
  const cloudRef = useRef<ShaderMaterial>(null)
  const atmoRef = useRef<ShaderMaterial>(null)
  const sunRef = useRef<Group>(null)

  const earthUniforms = useMemo(
    () => ({
      uAlbedo: { value: albedo },
      uLights: { value: lights },
      uElevation: { value: elevation },
      ...Object.fromEntries(
        DETAIL_PATCHES.map((_, i) => [
          `uDetail${i}`,
          { value: null as Texture | null },
        ]),
      ),
      uDetailRect: { value: DETAIL_RECTS },
      uDetailOn: { value: DETAIL_PATCHES.map(() => 0) },
      uSun: { value: new Vector3(1, 0, 0) },
      uSeaLevel: { value: 0 },
      uIceN: { value: 75 },
      uIceS: { value: -65 },
      uSnowN: { value: 60 },
      uSnowS: { value: -55 },
      uSnowAlt: { value: 4500 },
      uArid: { value: 0 },
      uTime: { value: 0 },
      uWaves: { value: vec4s(MAX_WAVES) },
      uWaveStrength: { value: zeros(MAX_WAVES) },
      uAsh: { value: vec4s(MAX_ASHES) },
      uAshAmount: { value: zeros(MAX_ASHES) },
      uFires: { value: vec4s(MAX_FIRES) },
      uFireInfo: {
        value: Array.from({ length: MAX_FIRES }, () => new Vector2()),
      },
      uDroughts: { value: vec4s(MAX_DROUGHTS) },
      uDroughtAmount: { value: zeros(MAX_DROUGHTS) },
      uAurora: { value: new Vector2(0, 90) },
      uMagPole: { value: MAG_POLE },
    }),
    [albedo, lights, elevation],
  )

  const cloudUniforms = useMemo(
    () => ({
      uClouds: { value: clouds },
      uSun: { value: new Vector3(1, 0, 0) },
      uCover: { value: 0.55 },
      uOffset: { value: 0 },
      uTime: { value: 0 },
      uStorms: { value: vec4s(MAX_STORMS) },
      uStormInfo: {
        value: Array.from({ length: MAX_STORMS }, () => new Vector2()),
      },
    }),
    [clouds],
  )

  const atmoUniforms = useMemo(
    () => ({ uSun: { value: new Vector3(1, 0, 0) } }),
    [],
  )

  // 프레임마다 새로 만들지 않고 고쳐 씀
  const sun = useMemo(() => new Vector3(), [])

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime()
    const frame = readFrame(t)
    sun.set(...frame.sun).normalize()
    const earth = earthRef.current
    if (earth) {
      const u = earth.uniforms
      u.uSun.value.copy(sun)
      u.uSeaLevel.value = frame.seaLevel
      u.uIceN.value = frame.seaIceLatN
      u.uIceS.value = frame.seaIceLatS
      u.uSnowN.value = frame.snowLatN
      u.uSnowS.value = frame.snowLatS
      u.uSnowAlt.value = frame.snowAltitude
      u.uArid.value = frame.aridity
      u.uTime.value = t
      for (let i = 0; i < MAX_WAVES; i++) {
        const w = frame.waves.at(i)
        if (w) u.uWaves.value[i].set(...w.center, w.radius)
        u.uWaveStrength.value[i] = w?.strength ?? 0
      }
      for (let i = 0; i < MAX_ASHES; i++) {
        const a = frame.ashes.at(i)
        if (a) u.uAsh.value[i].set(...a.center, a.radius)
        u.uAshAmount.value[i] = a?.amount ?? 0
      }
      for (let i = 0; i < MAX_FIRES; i++) {
        const f = frame.fires.at(i)
        if (f) u.uFires.value[i].set(...f.center, f.radius)
        u.uFireInfo.value[i].set(f?.intensity ?? 0, f?.scar ?? 0)
      }
      for (let i = 0; i < MAX_DROUGHTS; i++) {
        const d = frame.droughts.at(i)
        if (d) u.uDroughts.value[i].set(...d.center, d.radius)
        u.uDroughtAmount.value[i] = d?.amount ?? 0
      }
      u.uAurora.value.set(frame.aurora.strength, frame.aurora.lat)
    }
    const cloud = cloudRef.current
    if (cloud) {
      const u = cloud.uniforms
      u.uSun.value.copy(sun)
      u.uCover.value = frame.cloudCover
      u.uOffset.value = frame.cloudOffset
      u.uTime.value = t
      for (let i = 0; i < MAX_STORMS; i++) {
        const s = frame.storms.at(i)
        if (s) u.uStorms.value[i].set(...s.center, s.radius)
        u.uStormInfo.value[i].set(s?.strength ?? 0, s?.hemisphere ?? 1)
      }
    }
    atmoRef.current?.uniforms.uSun.value.copy(sun)
    sunRef.current?.position.copy(sun).multiplyScalar(10)
  })

  // 셰이더를 병렬로 미리 컴파일한 뒤 보여 줘 첫 화면에서 메인 스레드가 오래 멈추지 않게 함
  const rootRef = useRef<Group>(null)
  const [compiled, setCompiled] = useState(false)
  const gl = useThree((state) => state.gl)
  const camera = useThree((state) => state.camera)
  const scene = useThree((state) => state.scene)
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    // 드라이버에 따라 컴파일 완료 알림이 오지 않을 수 있어, 일정 시간이 지나면 그냥 보여 줌
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, COMPILE_TIMEOUT_MS)
    })
    Promise.race([gl.compileAsync(root, camera, scene), timeout])
      .catch(() => undefined)
      .then(() => {
        if (!cancelled) setCompiled(true)
      })
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [gl, camera, scene])

  useEffect(() => {
    if (compiled) onReady?.()
  }, [compiled, onReady])

  // 고해상도 고도 패치(한반도 약 60KB·도쿄만 5KB·네덜란드 21KB)는 지구가 보인 뒤에 받아 첫 화면을 늦추지 않음.
  // 받지 못한 곳은 전 세계 고도만으로 그림.
  // React Three Fiber는 uniforms 항목을 재질 쪽 객체로 복사하므로, 나중에 바꿀 값은 재질의 uniforms에 씀
  useEffect(() => {
    const material = earthRef.current
    if (!compiled || !material || typeof createImageBitmap === 'undefined')
      return
    let cancelled = false
    // 패치 이미지는 useLoader 캐시가 아니라 여기서 직접 받으므로, 텍스처를 해제할 때 함께 닫음
    const loaded: Array<{ texture: Texture; bitmap: ImageBitmap }> = []
    const loader = new ImageBitmapLoader()
    configureLoader(loader)
    // 패치를 다 받으면(못 받은 것 포함) 지구에 쓴 파일을 오프라인 캐시에 넣음
    let settled = 0
    const settle = () => {
      settled += 1
      if (settled === DETAIL_PATCHES.length && !cancelled)
        void warmOfflineCache(PLANET_FILES)
    }
    DETAIL_PATCHES.forEach((patch, i) => {
      loader.load(
        patch.url,
        (bitmap) => {
          if (cancelled) {
            bitmap.close()
            return
          }
          const texture = new Texture(bitmap)
          texture.flipY = false
          texture.colorSpace = NoColorSpace
          texture.needsUpdate = true
          loaded.push({ texture, bitmap })
          material.uniforms[`uDetail${i}`].value = texture
          ;(material.uniforms.uDetailOn.value as number[])[i] = 1
          // 그리기를 쉬는 중(frameloop="demand")에도 바로 보이게
          invalidate()
          settle()
        },
        undefined,
        settle,
      )
    })
    return () => {
      cancelled = true
      DETAIL_PATCHES.forEach((_, i) => {
        ;(material.uniforms.uDetailOn.value as number[])[i] = 0
        material.uniforms[`uDetail${i}`].value = null
      })
      for (const { texture, bitmap } of loaded) {
        texture.dispose()
        bitmap.close()
      }
    }
  }, [compiled, invalidate])

  return (
    <group ref={rootRef} visible={compiled}>
      {/* 태양 방향 (구조물 조명·우주 차양 위치 기준) */}
      <group ref={sunRef} name="sun-light" />
      <SunLight anchor={sunRef} />
      <mesh
        name="earth"
        onClick={(event: ThreeEvent<MouseEvent>) => {
          if (event.delta > 4) return
          const { x, y, z } = event.point
          onSurfaceClick?.([x, y, z])
        }}
      >
        <sphereGeometry args={[1, 128, 64]} />
        <shaderMaterial
          ref={earthRef}
          vertexShader={earthVertex}
          fragmentShader={earthFragment}
          uniforms={earthUniforms}
        />
      </mesh>
      {showClouds ? (
        <mesh scale={1.012} raycast={() => null}>
          <sphereGeometry args={[1, 96, 48]} />
          <shaderMaterial
            ref={cloudRef}
            vertexShader={earthVertex}
            fragmentShader={cloudFragment}
            uniforms={cloudUniforms}
            transparent
            depthWrite={false}
          />
        </mesh>
      ) : null}
      <mesh scale={1.09} raycast={() => null}>
        <sphereGeometry args={[1, 64, 32]} />
        <shaderMaterial
          ref={atmoRef}
          vertexShader={atmosphereVertex}
          fragmentShader={atmosphereFragment}
          uniforms={atmoUniforms}
          side={BackSide}
          blending={AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>
    </group>
  )
}

/** 구조물(표준 재질)을 비추는 태양광. 태양 방향 그룹을 따라갑니다 */
function SunLight({ anchor }: { anchor: RefObject<Group | null> }) {
  const ref = useRef<DirectionalLight>(null)
  useFrame(() => {
    const light = ref.current
    if (anchor.current && light) light.position.copy(anchor.current.position)
  })
  return (
    <>
      <ambientLight intensity={0.25} />
      <directionalLight ref={ref} intensity={2.2} />
    </>
  )
}
