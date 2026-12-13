// 지구 본체입니다: 지표(지구 셰이더를 입힌 구), 구름(살짝 큰 구), 대기(더 큰 구의 안쪽 면) 세 겹의 구로 이루어집니다.
//
// 이 파일의 핵심 패턴(성능):
// - 텍스처는 한 번 받아 GPU에 올리고, 매 프레임 바뀌는 것은 셰이더 입력값(uniform)뿐입니다.
// - uniform은 React 상태가 아니라, useFrame 안에서 재질(material)의 uniforms 객체에 "직접" 씁니다. 다시 그리기(리렌더)가 일어나지 않습니다.
// - 주의(겪었던 함정): React Three Fiber는 <shaderMaterial uniforms={…}>로 넘긴 객체를 재질 쪽으로 복사합니다.
//   그래서 마운트한 뒤에 값을 바꾸려면 넘겼던 객체가 아니라 ref.current.uniforms에 써야 반영됩니다.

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
  ALBEDO_LARGE,
  CLOUDS_LARGE,
  DETAIL_PATCHES,
  TEXTURES,
  TEXTURES_SMALL,
  prefersLargeTextures,
  prefersSmallTextures,
} from '@/shared/config'
import {
  isAvailableOffline,
  latLonToVector3,
  runWhenIdleAfterLoad,
  warmOfflineCache,
} from '@/shared/lib'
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

/** Planet이 받는 값 */
interface PlanetProps {
  /** 매 프레임 호출해 셰이더 값을 받습니다 (리렌더 없이 갱신) */
  readFrame: (elapsedSeconds: number) => PlanetFrame
  showClouds?: boolean
  /** 지구 표면을 눌렀을 때 그 지점의 위경도 */
  onSurfaceClick?: (point: Vec3) => void
  /** 셰이더 컴파일을 마치고 지구가 처음 보이게 되면 */
  onReady?: () => void
}

// 큰 텍스처와 작은 텍스처 가운데 무엇을 쓸지는 처음 불러올 때 한 번만 정합니다(도중에 바꾸면 텍스처를 다시 받아야 하므로)
const TEXTURE_SET = prefersSmallTextures() ? TEXTURES_SMALL : TEXTURES
const TEXTURE_URLS = [
  TEXTURE_SET.albedo,
  TEXTURE_SET.lights,
  TEXTURE_SET.elevation,
  TEXTURE_SET.clouds,
]

// 이미지 로더 설정. ImageBitmapLoader는 그림 파일의 해석(디코딩)을 메인 스레드 밖에서 해서, 큰 텍스처를 풀 때 화면이 멈추는 시간을 줄입니다.
// flipY: 그림의 위아래를 뒤집어 받음(텍스처 좌표는 아래가 0). 뒤의 두 옵션은 "색을 건드리지 말고 값 그대로"(고도 자료는 색이 아니라 숫자이므로)
const configureLoader = (loader: ImageBitmapLoader) => {
  loader.setOptions({
    imageOrientation: 'flipY',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  })
}

/** 지구를 그리는 데 쓰는 사이트 안의 파일 전부(텍스처, 육지 고도 격자, 고도 패치). 오프라인 캐시에 넣을 목록입니다 */
export const PLANET_FILES: readonly string[] = [
  ...TEXTURE_URLS,
  TEXTURES.landGrid,
  ...DETAIL_PATCHES.map((patch) => patch.url),
]

/**
 * 지구 텍스처를 미리 받아 해석해 둡니다. useLoader.preload로 받은 결과는 캐시에 남아, 지구를 그릴 때 같은 것을 다시 받지 않습니다.
 * 지구를 그리기 전에 페이지를 떠나도 다음에 오프라인으로 그릴 수 있게, 같은 파일들을 서비스 워커 캐시에도 넣습니다
 */
export function preloadPlanet() {
  useLoader.preload(ImageBitmapLoader, TEXTURE_URLS, configureLoader)
  void warmOfflineCache(PLANET_FILES)
}

/**
 * 고도 패치가 덮는 범위를 지구 텍스처 좌표(0~1)로 바꿔 둡니다. u는 경도(−180도가 0), v는 위도(−90도가 0).
 * Vector4에 (서, 남, 동, 북)을 담아 셰이더로 넘깁니다
 */
const DETAIL_RECTS = DETAIL_PATCHES.map(
  ({ bounds }) =>
    new Vector4(
      (bounds.west + 180) / 360,
      (bounds.south + 90) / 180,
      (bounds.east + 180) / 360,
      (bounds.north + 90) / 180,
    ),
)

/** 지자기 북극의 방향(오로라 띠의 중심) */
const MAG_POLE = new Vector3(...latLonToVector3(GEOMAGNETIC_POLE)).normalize()

/**
 * GPU 없이 CPU로 그리는 소프트웨어 렌더러인지(SwiftShader·llvmpipe 등). 이런 곳에서 4K 두 장을 올리면
 * 밉맵을 만드느라 몇 초씩 멈추므로 4K를 받지 않습니다. 렌더러 이름을 알 수 없으면 실제 GPU로 봅니다
 */
function isSoftwareRenderer(
  context: WebGLRenderingContext | WebGL2RenderingContext,
) {
  // 크롬은 RENDERER로 "WebKit WebGL"만 알려 주므로, 실제 이름은 디버그 확장으로 읽음(없으면 RENDERER)
  const debug = context.getExtension('WEBGL_debug_renderer_info')
  const name: unknown = context.getParameter(
    debug ? debug.UNMASKED_RENDERER_WEBGL : context.RENDERER,
  )
  return typeof name === 'string' && /swiftshader|llvmpipe|software/i.test(name)
}

/** 셰이더 컴파일 완료를 기다리는 최대 시간(ms) */
export const COMPILE_TIMEOUT_MS = 4000

/** 길이 n의 Vector4 배열 / 0 배열을 만드는 도우미(셰이더의 배열 uniform의 처음 값) */
const vec4s = (n: number) => Array.from({ length: n }, () => new Vector4())
const zeros = (n: number) => Array.from({ length: n }, () => 0)

/** 지구 */
export function Planet({
  readFrame,
  showClouds = true,
  onSurfaceClick,
  onReady,
}: PlanetProps) {
  // 텍스처 네 장을 받습니다. useLoader는 다 받을 때까지 이 컴포넌트를 "멈추고"(Suspense) 받으면 이어서 그립니다. 같은 주소는 캐시에서 꺼냅니다
  const bitmaps = useLoader(ImageBitmapLoader, TEXTURE_URLS, configureLoader)
  // 받은 그림(ImageBitmap)을 three.js 텍스처로 만듭니다. bitmaps가 바뀔 때만 다시 만듭니다(useMemo)
  const [albedo, lights, elevation, clouds] = useMemo(
    () =>
      bitmaps.map((bitmap, i) => {
        const texture = new Texture(bitmap)
        texture.flipY = false
        // 색 공간: 지표 색과 도시 불빛(앞의 두 장)만 sRGB로 해석하고, 고도·구름 양은 숫자라 값 그대로 둡니다.
        // 잘못 지정하면 고도 값이 휘어 침수 경계가 틀어집니다
        texture.colorSpace = i < 2 ? SRGBColorSpace : NoColorSpace
        // 지표 색만 비등방성 필터링(비스듬히 볼 때의 흐림을 줄임)
        if (i === 0) texture.anisotropy = 8
        texture.needsUpdate = true
        return texture
      }),
    [bitmaps],
  )

  // 직접 만든 텍스처는 R3F가 알아서 치우지 않으므로, 지구가 사라질 때(또는 텍스처가 바뀔 때) GPU 메모리를 돌려줍니다.
  // 원본 그림은 useLoader 캐시가 들고 있어, 다시 그리면 다시 받지 않고 그대로 올립니다.
  // 이펙트가 "정리 함수만" 돌려주는 모양: () => () => { … }
  useEffect(
    () => () => {
      for (const texture of [albedo, lights, elevation, clouds])
        texture.dispose()
    },
    [albedo, lights, elevation, clouds],
  )

  // 세 재질과 태양 방향 그룹의 ref. useFrame에서 직접 고치려고 들고 있습니다
  const earthRef = useRef<ShaderMaterial>(null)
  const cloudRef = useRef<ShaderMaterial>(null)
  const atmoRef = useRef<ShaderMaterial>(null)
  const sunRef = useRef<Group>(null)

  // 지구 셰이더의 입력값(uniform) 처음 값. { value: … } 모양은 three.js의 약속입니다.
  // 텍스처가 바뀔 때만 새로 만듭니다. 매번 새 객체를 넘기면 R3F가 재질을 다시 설정합니다
  const earthUniforms = useMemo(
    () => ({
      uAlbedo: { value: albedo },
      uLights: { value: lights },
      uElevation: { value: elevation },
      // 고도 패치마다 uDetail0, uDetail1 … 칸을 만들어 펼쳐 넣음(처음에는 비어 있음: null)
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
      // 구름 그림자는 구름 층과 같은 텍스처·흐름·양을 써야 모양이 맞음. 켜고 끄기(uCloudShadow)는 useFrame이 매 프레임 넣음
      uClouds: { value: clouds },
      uCloudOffset: { value: 0 },
      uCloudCover: { value: 0.55 },
      uCloudShadow: { value: 1 },
    }),
    [albedo, lights, elevation, clouds],
  )

  // 구름 셰이더의 입력값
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

  // 대기 셰이더의 입력값
  const atmoUniforms = useMemo(
    () => ({ uSun: { value: new Vector3(1, 0, 0) } }),
    [],
  )

  // 태양 방향 벡터. 프레임마다 새로 만들지 않고 하나를 고쳐 씁니다
  const sun = useMemo(() => new Vector3(), [])

  // 매 프레임: 모델이 계산한 값(frame)을 세 재질의 uniform에 옮겨 씁니다. React 상태를 거치지 않으므로 다시 그리기가 없습니다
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
      // 배열 uniform은 길이가 고정이라, 재해 수가 한도보다 적으면 나머지 칸은 세기 0으로 채워 "없음"을 표시합니다.
      // Vector4에는 (중심 x, y, z, 반지름)을 담습니다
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
      u.uCloudOffset.value = frame.cloudOffset
      u.uCloudCover.value = frame.cloudCover
      // 구름을 끄면 그림자도 없앰(보이지 않는 구름의 그림자가 남지 않게)
      u.uCloudShadow.value = showClouds ? 1 : 0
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
    // 대기 재질과 태양 방향 그룹도 갱신. 태양 그룹은 지구에서 10만큼 떨어진 곳에 둡니다(구조물을 비추는 조명의 위치)
    atmoRef.current?.uniforms.uSun.value.copy(sun)
    sunRef.current?.position.copy(sun).multiplyScalar(10)
  })

  // 셰이더 미리 컴파일. 셰이더는 처음 그릴 때 컴파일되는데, 지구 셰이더는 커서 그 순간 화면이 오래 멈춥니다.
  // compileAsync로 미리(가능하면 병렬로) 컴파일하고, 끝난 뒤에야 지구를 보여 줍니다(visible)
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
    // 드라이버에 따라 컴파일 완료 알림이 오지 않을 수 있습니다. 그래서 "컴파일 완료"와 "4초 타이머" 가운데 먼저 끝나는 쪽을 기다립니다(Promise.race).
    // 컴파일이 실패해도(catch) 그냥 보여 줍니다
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

  // 컴파일이 끝나 지구가 보이게 되면 부모에게 알림
  useEffect(() => {
    if (compiled) onReady?.()
  }, [compiled, onReady])

  // 고해상도 고도 패치는 지구가 보인 "뒤에" 받습니다(첫 화면을 늦추지 않음). 받지 못한 곳은 전 세계 고도만으로 그립니다.
  // 위에서 말한 함정 때문에, 받은 텍스처는 넘겼던 earthUniforms가 아니라 재질(material.uniforms)에 직접 넣습니다
  useEffect(() => {
    const material = earthRef.current
    if (!compiled || !material || typeof createImageBitmap === 'undefined')
      return
    let cancelled = false
    // 패치 그림은 useLoader 캐시를 거치지 않고 여기서 직접 받으므로, 치울 때 텍스처와 그림을 함께 닫아야 합니다
    const loaded: Array<{ texture: Texture; bitmap: ImageBitmap }> = []
    const loader = new ImageBitmapLoader()
    configureLoader(loader)
    // 패치를 다 받으면(못 받은 것 포함) 지구에 쓴 파일들을 오프라인 캐시에 넣습니다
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
          // 받는 사이에 지구가 사라졌으면 받은 그림을 바로 닫음(메모리 누수 방지)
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
          // 줄 앞의 세미콜론: 이 프로젝트는 세미콜론을 쓰지 않는데, 줄이 괄호로 시작하면 윗줄과 이어진 식으로 읽히므로 앞에 하나 붙입니다
          ;(material.uniforms.uDetailOn.value as number[])[i] = 1
          // 지금은 그리기를 쉬는 중일 수 있으므로(필요할 때만 그리기) 다시 그리기를 요청해 패치가 바로 보이게 합니다
          invalidate()
          settle()
        },
        // loader.load(주소, 성공 콜백, 진행 콜백, 실패 콜백). 실패해도 settle을 불러 수를 맞춥니다
        undefined,
        settle,
      )
    })
    // 정리: 패치를 끄고, 받은 텍스처와 그림을 닫음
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

  // 넓은 화면이면 지구가 보인 뒤 4K 지표·구름을 받아 바꿔 끼웁니다(첫 화면은 2K로 빨리). 색감·구름 무늬는 2K와 같고 결만 선명해집니다.
  // 고도 패치와 같은 함정 때문에 재질(material.uniforms)에 직접 넣고, 사라질 때는 2K로 되돌린 뒤 메모리를 돌려줍니다
  useEffect(() => {
    const material = earthRef.current
    if (
      !compiled ||
      !material ||
      TEXTURE_SET === TEXTURES_SMALL ||
      !prefersLargeTextures() ||
      typeof createImageBitmap === 'undefined' ||
      gl.capabilities.maxTextureSize < 4096 ||
      isSoftwareRenderer(gl.getContext())
    )
      return
    // 바꿔 끼울 것: 지표는 sRGB 색, 구름은 숫자(구름 양)라 값 그대로. 구름은 구름 층과 지구의 구름 그림자 둘 다에 넣음
    const swaps = [
      {
        url: ALBEDO_LARGE,
        srgb: true,
        apply: (texture: Texture) => {
          material.uniforms.uAlbedo.value = texture
        },
      },
      {
        url: CLOUDS_LARGE,
        srgb: false,
        apply: (texture: Texture) => {
          material.uniforms.uClouds.value = texture
          const cloud = cloudRef.current
          if (cloud) cloud.uniforms.uClouds.value = texture
        },
      },
    ]
    let cancelled = false
    const loaded: Array<{ texture: Texture; bitmap: ImageBitmap }> = []
    const loader = new ImageBitmapLoader()
    configureLoader(loader)
    const load = (swap: (typeof swaps)[number]) =>
      loader.load(swap.url, (bitmap) => {
        if (cancelled) {
          bitmap.close()
          return
        }
        const texture = new Texture(bitmap)
        texture.flipY = false
        texture.colorSpace = swap.srgb ? SRGBColorSpace : NoColorSpace
        texture.anisotropy = 8
        texture.needsUpdate = true
        loaded.push({ texture, bitmap })
        swap.apply(texture)
        invalidate()
        // 다음에 오프라인으로 열어도 4K로 보이게 캐시에 넣음(이 기기가 실제로 쓴 것만)
        void warmOfflineCache([swap.url])
      })
    // 지구가 보인 직후에는 정지 이미지를 걷어 내고 첫 프레임을 그리느라 바쁘므로, 2초 뒤 한가할 때 받음
    // (곧바로 받으면 4K를 GPU에 올리는 일이 첫 표시와 겹쳐 3D가 보이기까지 약 0.5초 늦어졌음).
    // 오프라인이고 캐시에 없으면 받지 않고 2K로 둠(실패한 요청을 남기지 않게)
    const cancelIdle = runWhenIdleAfterLoad(
      () => {
        for (const swap of swaps)
          void isAvailableOffline(swap.url).then((ok) => {
            if (ok && !cancelled) load(swap)
          })
      },
      { delayMs: 2000, timeoutMs: 5000 },
    )
    return () => {
      cancelled = true
      cancelIdle()
      material.uniforms.uAlbedo.value = albedo
      material.uniforms.uClouds.value = clouds
      for (const { texture, bitmap } of loaded) {
        texture.dispose()
        bitmap.close()
      }
    }
  }, [compiled, gl, invalidate, albedo, clouds])

  return (
    <group ref={rootRef} visible={compiled}>
      {/* 태양 방향을 나타내는 빈 그룹. 다른 층(구조물 조명, 우주 차양막의 위치)이 이름("sun-light")으로 찾아 씁니다 */}
      <group ref={sunRef} name="sun-light" />
      <SunLight anchor={sunRef} />
      {/* 지표. 구(반지름 1, 가로 128·세로 64칸)에 지구 셰이더를 입힙니다. 256×128로 늘려 봤으나 소프트웨어 WebGL에서 프레임이 눈에 띄게 줄어 그대로 둠 */}
      <mesh
        name="earth"
        // 클릭한 지점을 부모에게 알림. event.delta는 누른 곳과 뗀 곳의 거리(픽셀): 4픽셀 넘게 움직였으면 클릭이 아니라 끌기(돌리기)로 봅니다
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
      {/*
        구름: 지표보다 1.2% 큰 구. raycast를 꺼서 클릭이 구름을 지나 지표에 닿게 합니다.
        depthWrite={false}: 반투명한 것은 깊이를 기록하지 않아야 뒤의 물체가 가려지지 않습니다
      */}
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
      {/* 대기: 9% 큰 구의 "안쪽 면"만 그리고(BackSide) 빛을 더하는 방식(AdditiveBlending)으로 섞어 가장자리에 푸른 테두리를 만듭니다 */}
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

/**
 * 구조물 모형(표준 재질)을 비추는 조명. 태양 방향 그룹을 매 프레임 따라갑니다.
 * 지구는 셰이더가 직접 낮밤을 계산하지만, 구조물 모형은 three.js의 표준 재질이라 진짜 조명이 필요합니다
 */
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
