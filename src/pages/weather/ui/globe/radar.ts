// 비 레이더: 세계를 네모로 편 그림(메르카토르 타일)을 지구에 입힙니다. 켜면 지난 한 시간을 한 번 흘리고 가장 새 장에 멈춥니다.
// 다가가면 보고 있는 곳만 촘촘한 타일을 더 받아 덧댑니다.

import {
  CanvasTexture,
  LinearFilter,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector4,
} from 'three'
import type { RadarFrame } from '../../model/now'
import { GLOBE_VERTEX } from './shaders'

const FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vNormal;
varying vec3 vEye;
uniform sampler2D uA;
uniform sampler2D uB;
uniform sampler2D uClose;
uniform float uShare;
uniform vec4 uBox;
const float PI = 3.14159265;
void main() {
  vec3 n = normalize(vNormal);
  float lat = asin(clamp(n.y, -1.0, 1.0));
  // 85도 위로는 타일이 없음
  if (abs(lat) > 1.484) discard;
  vec2 at = vec2(atan(-n.z, n.x) / (2.0 * PI) + 0.5, 0.5 - log(tan(PI / 4.0 + lat / 2.0)) / (2.0 * PI));
  vec2 flat_ = vec2(at.x, 1.0 - at.y);
  vec4 wide = mix(textureGrad(uA, flat_, vec2(0.0), vec2(0.0)), textureGrad(uB, flat_, vec2(0.0), vec2(0.0)), uShare);
  vec2 inside = (at - uBox.xy) / max(uBox.zw, vec2(1e-6));
  vec4 colour = wide;
  if (uBox.z > 0.0 && inside.x > 0.0 && inside.y > 0.0 && inside.x < 1.0 && inside.y < 1.0)
    colour = textureGrad(uClose, vec2(inside.x, 1.0 - inside.y), vec2(0.0), vec2(0.0));
  if (colour.a < 0.02) discard;
  gl_FragColor = vec4(colour.rgb, colour.a * 0.88);
}`

const TILE = 512
/** 무료로 열린 가장 촘촘한 단계 */
const DEEPEST = 7
/** 한 장에 머무는 시간(초) */
const PACE = 0.7

/** 타일 한 장. 비가 없는 곳은 빈 그림이라 실패해도 비워 둠 */
const tile = async (
  frame: RadarFrame,
  z: number,
  x: number,
  y: number,
  signal: AbortSignal,
) => {
  // 색은 넓은 범위용(2), 부드럽게, 눈은 다른 색으로
  const response = await fetch(
    `${frame.root}/${TILE}/${z}/${x}/${y}/2/1_1.png`,
    { signal },
  ).catch(() => undefined)
  return response?.ok ? createImageBitmap(await response.blob()) : undefined
}

async function sheet(
  frame: RadarFrame,
  z: number,
  [left, top, right, bottom]: readonly [number, number, number, number],
  signal: AbortSignal,
) {
  const canvas = document.createElement('canvas')
  canvas.width = (right - left + 1) * TILE
  canvas.height = (bottom - top + 1) * TILE
  const pen = canvas.getContext('2d')
  const all = 2 ** z
  const jobs: Promise<void>[] = []
  for (let y = top; y <= bottom; y++)
    for (let x = left; x <= right; x++)
      jobs.push(
        tile(frame, z, ((x % all) + all) % all, y, signal).then((image) => {
          if (image) pen?.drawImage(image, (x - left) * TILE, (y - top) * TILE)
        }),
      )
  await Promise.all(jobs)
  const texture = new CanvasTexture(canvas)
  texture.minFilter = LinearFilter
  texture.generateMipmaps = false
  return texture
}

const DEG = Math.PI / 180
const mercator = (lat: number) =>
  0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * DEG) / 2)) / (2 * Math.PI)

export class RadarShell {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>
  private sheets: CanvasTexture[] = []
  private frames: readonly RadarFrame[] = []
  private stop = new AbortController()
  private closing?: AbortController
  private started = 0
  private closeKey = ''
  private checked = 0
  /** 지난 한 시간을 되풀이해 흘릴지. 끄면 가장 새 장에 멈춤 */
  looping = false
  /** 지금 보이는 장의 시각 */
  shown?: number

  constructor() {
    this.mesh = new Mesh(
      new SphereGeometry(1.007, 192, 96),
      new ShaderMaterial({
        vertexShader: GLOBE_VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: {
          uA: { value: null },
          uB: { value: null },
          uClose: { value: null },
          uShare: { value: 0 },
          uBox: { value: new Vector4(0, 0, 0, 0) },
        },
        transparent: true,
        depthWrite: false,
      }),
    )
    this.mesh.visible = false
  }

  /** 새 장이 오면 그때까지는 앞의 장을 그대로 보임 */
  async set(frames: readonly RadarFrame[] | undefined) {
    this.stop.abort()
    this.stop = new AbortController()
    const { signal } = this.stop
    if (!frames?.length) {
      this.mesh.visible = false
      this.clear()
      return
    }
    const sheets = await Promise.all(
      frames.map((frame) => sheet(frame, 2, [0, 0, 3, 3], signal)),
    )
    if (signal.aborted) return sheets.forEach((one) => one.dispose())
    this.clear()
    this.frames = frames
    this.sheets = sheets
    this.started = 0
    this.mesh.visible = true
  }

  /** 처음부터 다시 한 번 흘림 */
  replay() {
    this.started = 0
  }

  update(
    now: number,
    view: { lat: number; lon: number; reach: number },
    still: boolean,
  ) {
    const last = this.sheets.length - 1
    if (!this.mesh.visible || last < 0) {
      this.shown = undefined
      return
    }
    this.started ||= now
    const passed = (now - this.started) / 1000 / PACE
    // 한 바퀴 뒤 가장 새 장에서 넉 장만큼 쉼
    const at = still
      ? last
      : Math.min(last, this.looping ? passed % (last + 5) : passed)
    const from = Math.floor(at)
    const { uniforms } = this.mesh.material
    uniforms.uA.value = this.sheets[from]
    uniforms.uB.value = this.sheets[Math.min(last, from + 1)]
    uniforms.uShare.value = at - from
    this.shown = this.frames[Math.round(at)].time
    // 흐르는 동안에는 촘촘한 그림(가장 새 장)을 감춤
    uniforms.uBox.value.z = at === last ? this.box.z : 0
    if (now - this.checked < 600) return
    this.checked = now
    this.look(view, this.frames[last])
  }
  private box = { z: 0 }

  /** 보고 있는 곳을 덮는 촘촘한 타일을 받음 */
  private look(
    { lat, lon, reach }: { lat: number; lon: number; reach: number },
    frame: RadarFrame,
  ) {
    const wide = Math.min(170, (reach / DEG) * 2)
    const z = Math.min(DEEPEST, Math.round(Math.log2((360 / wide) * 2.2)))
    if (z < 4) {
      this.box.z = 0
      this.closeKey = ''
      return
    }
    const all = 2 ** z
    const x = ((lon + 180) / 360) * all
    const y = mercator(Math.max(-84, Math.min(84, lat))) * all
    const spanX = Math.min(2, Math.ceil(wide / (360 / all) / 2))
    const area = [
      Math.floor(x) - spanX,
      Math.max(0, Math.floor(y) - 1),
      Math.floor(x) + spanX,
      Math.min(all - 1, Math.floor(y) + 1),
    ] as const
    const key = `${frame.time}/${z}/${area.join()}`
    if (key === this.closeKey) return
    this.closeKey = key
    this.closing?.abort()
    const closing = new AbortController()
    this.closing = closing
    void sheet(frame, z, area, closing.signal).then((texture) => {
      if (closing.signal.aborted) return texture.dispose()
      const { uniforms } = this.mesh.material
      uniforms.uClose.value?.dispose()
      uniforms.uClose.value = texture
      const width = (area[2] - area[0] + 1) / all
      uniforms.uBox.value.set(
        area[0] / all,
        area[1] / all,
        width,
        (area[3] - area[1] + 1) / all,
      )
      this.box.z = width
    })
  }

  private clear() {
    for (const one of this.sheets) one.dispose()
    this.sheets = []
    this.box.z = 0
    this.closeKey = ''
  }

  dispose() {
    this.stop.abort()
    this.closing?.abort()
    this.clear()
    this.mesh.material.uniforms.uClose.value?.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
