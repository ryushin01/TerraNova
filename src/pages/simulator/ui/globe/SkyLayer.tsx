// 밤하늘 층입니다: 실제 별(예일 밝은 별 목록), 은하수, 태양 빛무리, 실제 위치의 달.
// 지구가 보인 뒤 따로 받는 코드 조각(lazy)이라 첫 화면과 3D 묶음을 키우지 않습니다. 별 자료·달 그림도 그때 받습니다.
// 별과 은하수는 하늘 좌표(model/sky.ts)에 두고 그룹 전체를 지구 축으로 돌려(siderealAngle) 지구 고정 좌표에 맞춥니다.
// 달은 태양 방향으로 비추므로 위상(초승달·보름달)이 저절로 생깁니다.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  AdditiveBlending,
  BackSide,
  DataTexture,
  ImageBitmapLoader,
  LinearFilter,
  RGBAFormat,
  SRGBColorSpace,
  Texture,
  Vector3,
} from 'three'
import type { Group, Mesh, ShaderMaterial, Sprite } from 'three'
import { SKY_FILES } from '@/shared/config'
import {
  isAvailableOffline,
  latLonToVector3,
  subsolarPoint,
  warmOfflineCache,
} from '@/shared/lib'
import { loadStars } from '../../api/loadStars'
import { buildSky, sunYearOf } from '../../model/frame'
import {
  MOON_DISTANCE,
  MOON_RADIUS,
  buildMilkyWay,
  starAppearance,
} from '../../model/sky'
import type { StarField } from '../../model/sky'
import { isHourFrozen } from '../../model/world/time'
import { useWorld } from '../../model/world/store'

/** 별·은하수·태양 빛무리를 둘 거리. 카메라의 먼 평면(200) 안, 카메라가 갈 수 있는 거리(7)보다 훨씬 멀게 */
const STAR_RADIUS = 120
const MILKY_WAY_RADIUS = 110
const SUN_DISTANCE = 100
/** 은하수 그림의 가로 픽셀(세로는 절반). 부드러운 빛이라 이 정도면 충분하고, 만드는 데 몇십 ms */
const MILKY_WAY_WIDTH = 512

const starVertex = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
uniform float uPixelRatio;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vColor = aColor;
  vAlpha = aAlpha;
  gl_PointSize = aSize * uPixelRatio;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const starFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  // 점 안에서 가운데가 밝고 가장자리로 부드럽게 사라지는 둥근 별
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.05, d) * vAlpha;
  if (a <= 0.0) discard;
  gl_FragColor = vec4(vColor, a);
}
`

const moonVertex = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
void main() {
  vUv = uv;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`

const moonFragment = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uSun;
varying vec2 vUv;
varying vec3 vNormalW;
void main() {
  // 태양을 향한 면만 밝게(위상). 0.05는 지구에서 반사된 빛(지구 반사광)이 어두운 면을 조금 비추는 것(그믐달이 검은 구멍처럼 보이지 않게)
  float light = max(dot(normalize(vNormalW), uSun), 0.0) * 1.1 + 0.05;
  gl_FragColor = vec4(texture2D(uMap, vUv).rgb * light, 1.0);
  #include <colorspace_fragment>
}
`

/** 태양 빛무리 그림(가운데 밝은 원반 + 넓게 퍼지는 빛). 한 번 만들어 Sprite에 씀 */
function buildSunGlow(size: number): DataTexture {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2)
      // 원반(r < 0.06)은 거의 흰빛, 바깥은 거리의 제곱에 반비례하듯 빠르게 옅어짐
      const disk = r < 0.06 ? 1 : 0
      const halo = Math.max(
        0,
        0.9 * Math.exp(-r * 7) + 0.25 * Math.exp(-r * 2.2),
      )
      const v = Math.min(1, disk + halo * (1 - r))
      const i = (y * size + x) * 4
      data[i] = 255
      data[i + 1] = Math.round(255 * (0.93 + 0.07 * disk))
      data[i + 2] = Math.round(255 * (0.8 + 0.2 * disk))
      data[i + 3] = Math.round(255 * Math.max(0, v))
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat)
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

interface SkyLayerProps {
  /** 실제 별을 다 받아 그리게 되면(장면은 그때 임시 별 배경을 끔) */
  onStarsReady?: () => void
}

/** 밤하늘 층 */
export function SkyLayer({ onStarsReady }: SkyLayerProps) {
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  const skyRef = useRef<Group>(null)
  const moonRef = useRef<Mesh>(null)
  const moonMaterialRef = useRef<ShaderMaterial>(null)
  const sunRef = useRef<Sprite>(null)
  const [stars, setStars] = useState<StarField | null>(null)
  const [moonMap, setMoonMap] = useState<Texture | null>(null)

  // 별 자료 받기. 받지 못하면(오프라인 첫 방문 등) 별 없이 은하수·태양·달만 그림
  useEffect(() => {
    const controller = new AbortController()
    // 오프라인이고 캐시에 없으면 요청하지 않음(실패한 요청을 남기지 않게). 그때는 임시 별 배경이 그대로 남음
    isAvailableOffline(SKY_FILES.stars)
      .then((ok) => {
        if (!ok) throw new Error('오프라인')
        return loadStars(controller.signal)
      })
      .then((field) => {
        setStars(field)
        void warmOfflineCache([SKY_FILES.stars])
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [])

  // 달 그림 받기(지구 텍스처와 같은 로더 설정: 메인 스레드 밖에서 해석)
  useEffect(() => {
    if (typeof createImageBitmap === 'undefined') return
    let cancelled = false
    let loaded: { texture: Texture; bitmap: ImageBitmap } | null = null
    const loader = new ImageBitmapLoader()
    loader.setOptions({ imageOrientation: 'flipY' })
    const load = () =>
      loader.load(SKY_FILES.moon, (bitmap) => {
        if (cancelled) {
          bitmap.close()
          return
        }
        const texture = new Texture(bitmap)
        texture.flipY = false
        texture.colorSpace = SRGBColorSpace
        texture.needsUpdate = true
        loaded = { texture, bitmap }
        setMoonMap(texture)
        void warmOfflineCache([SKY_FILES.moon])
      })
    // 오프라인이고 캐시에 없으면 달 없이 그림
    void isAvailableOffline(SKY_FILES.moon).then((ok) => {
      if (ok && !cancelled) load()
    })
    return () => {
      cancelled = true
      if (loaded) {
        loaded.texture.dispose()
        loaded.bitmap.close()
      }
    }
  }, [])

  // 별 속성(위치·크기·밝기·색). 별 자료가 오면 한 번 만듦
  const starAttributes = useMemo(() => {
    if (!stars) return null
    const positions = new Float32Array(stars.count * 3)
    const sizes = new Float32Array(stars.count)
    const alphas = new Float32Array(stars.count)
    for (let i = 0; i < stars.count; i++) {
      for (let k = 0; k < 3; k++)
        positions[i * 3 + k] = stars.directions[i * 3 + k] * STAR_RADIUS
      const look = starAppearance(stars.magnitudes[i])
      sizes[i] = look.size
      alphas[i] = look.alpha
    }
    return { positions, sizes, alphas, colors: stars.colors }
  }, [stars])

  // 별을 그리게 되면 장면에 알리고 한 번 다시 그림
  useEffect(() => {
    if (!starAttributes) return
    onStarsReady?.()
    invalidate()
  }, [starAttributes, onStarsReady, invalidate])
  useEffect(() => {
    if (moonMap) invalidate()
  }, [moonMap, invalidate])

  const milkyWay = useMemo(() => {
    const texture = new DataTexture(
      buildMilkyWay(MILKY_WAY_WIDTH),
      MILKY_WAY_WIDTH,
      MILKY_WAY_WIDTH / 2,
      RGBAFormat,
    )
    texture.magFilter = LinearFilter
    texture.colorSpace = SRGBColorSpace
    texture.needsUpdate = true
    return texture
  }, [])
  const sunGlow = useMemo(() => buildSunGlow(128), [])
  useEffect(
    () => () => {
      milkyWay.dispose()
      sunGlow.dispose()
    },
    [milkyWay, sunGlow],
  )

  const starUniforms = useMemo(
    () => ({ uPixelRatio: { value: gl.getPixelRatio() } }),
    [gl],
  )
  const moonUniforms = useMemo(
    () => ({ uMap: { value: moonMap }, uSun: { value: new Vector3(1, 0, 0) } }),
    [moonMap],
  )

  // 하루보다 빠른 속도에서는 별·달을 마지막 자리에 멈춤(실제로는 1년에 한 바퀴, 달은 한 달에 한 바퀴라 빠른 재생에서 어지럽게 돎)
  const sun = useMemo(() => new Vector3(), [])
  const lastSky = useRef<{ angle: number; moon: Vector3 } | null>(null)
  useFrame(() => {
    const state = useWorld.getState()
    if (!lastSky.current || !isHourFrozen(state.speed)) {
      const sky = buildSky(state)
      lastSky.current = { angle: sky.angle, moon: new Vector3(...sky.moon) }
    }
    const { angle, moon } = lastSky.current
    // 하늘 좌표 → 지구 고정 좌표: 지구 축(y)으로 −회전각(경도 = 적경 − 회전각)
    skyRef.current?.rotation.set(0, (-angle * Math.PI) / 180, 0)
    sun.set(...latLonToVector3(subsolarPoint(sunYearOf(state))))
    sunRef.current?.position.copy(sun).multiplyScalar(SUN_DISTANCE)
    moonRef.current?.position.copy(moon).multiplyScalar(MOON_DISTANCE)
    moonMaterialRef.current?.uniforms.uSun.value.copy(sun)
  })

  return (
    <>
      <group ref={skyRef} name="sky">
        {/* 은하수: 안쪽 면만 그리는 큰 구에 하늘 그림을 빛으로 더함 */}
        <mesh scale={MILKY_WAY_RADIUS}>
          <sphereGeometry args={[1, 48, 24]} />
          <meshBasicMaterial
            map={milkyWay}
            side={BackSide}
            blending={AdditiveBlending}
            transparent
            depthWrite={false}
            opacity={0.3}
            toneMapped={false}
          />
        </mesh>
        {starAttributes ? (
          <points name="stars">
            <bufferGeometry>
              <bufferAttribute
                attach="attributes-position"
                args={[starAttributes.positions, 3]}
              />
              <bufferAttribute
                attach="attributes-aSize"
                args={[starAttributes.sizes, 1]}
              />
              <bufferAttribute
                attach="attributes-aAlpha"
                args={[starAttributes.alphas, 1]}
              />
              <bufferAttribute
                attach="attributes-aColor"
                args={[starAttributes.colors, 3]}
              />
            </bufferGeometry>
            <shaderMaterial
              vertexShader={starVertex}
              fragmentShader={starFragment}
              uniforms={starUniforms}
              blending={AdditiveBlending}
              transparent
              depthWrite={false}
            />
          </points>
        ) : null}
      </group>
      {/* 태양 빛무리: 지구 뒤로 가면 깊이 검사로 저절로 가려짐 */}
      <sprite ref={sunRef} name="sun-glow" scale={16}>
        <spriteMaterial
          map={sunGlow}
          blending={AdditiveBlending}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      {moonMap ? (
        <mesh ref={moonRef} scale={MOON_RADIUS}>
          <sphereGeometry args={[1, 48, 24]} />
          <shaderMaterial
            ref={moonMaterialRef}
            vertexShader={moonVertex}
            fragmentShader={moonFragment}
            uniforms={moonUniforms}
          />
        </mesh>
      ) : null}
    </>
  )
}
