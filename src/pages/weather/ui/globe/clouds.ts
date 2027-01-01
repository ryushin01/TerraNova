// 지구를 덮는 구름 껍질: 위성이 찍은 지난 하루의 구름과, 예보한 구름양으로 드러내는 장식 구름에 함께 씁니다.

import {
  DataTexture,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three'
import type { Texture } from 'three'
import { asField, loadBitmap } from './frames'
import { CLOUD_FRAGMENT, GLOBE_VERTEX } from './shaders'

/** 한 장에서 다음 장으로 넘어가는 시간과, 가장 새 장에서 쉬는 시간(초) */
const PACE = 0.55
const REST = 4

export class CloudShell {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>
  private readonly blank = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  private pictures: Texture[] = []
  private asked = false

  constructor(radius: number) {
    this.blank.needsUpdate = true
    this.mesh = new Mesh(
      new SphereGeometry(radius, 128, 64),
      new ShaderMaterial({
        vertexShader: GLOBE_VERTEX,
        fragmentShader: CLOUD_FRAGMENT,
        uniforms: {
          uA: { value: this.blank },
          uB: { value: this.blank },
          uPattern: { value: this.blank },
          uShare: { value: 0 },
          uMode: { value: 0 },
          uSun: { value: new Vector3() },
        },
        transparent: true,
        depthWrite: false,
      }),
    )
    this.mesh.visible = false
  }

  /** 예보한 구름양 두 장을 섞어 보임. 없으면 감춤 */
  show(
    pair: { from: Texture; to: Texture; share: number } | undefined,
    sun: readonly [number, number, number],
  ) {
    this.mesh.visible = Boolean(pair)
    if (!pair) return
    const { uniforms } = this.mesh.material
    uniforms.uA.value = pair.from
    uniforms.uB.value = pair.to
    uniforms.uShare.value = pair.share
    uniforms.uMode.value = 1
    uniforms.uSun.value.set(...sun)
  }

  loadPattern(url: string) {
    if (this.asked) return
    this.asked = true
    void loadBitmap(url)
      .then((image) => {
        this.mesh.material.uniforms.uPattern.value = asField(image)
      })
      .catch(() => {
        this.asked = false
      })
  }

  /** 위성이 찍은 그림들. 앞이 가장 새것 */
  async film(urls: readonly string[] | undefined) {
    if (!urls) {
      this.mesh.visible = false
      return
    }
    if (!this.pictures.length)
      this.pictures = (await Promise.all(urls.map((url) => loadBitmap(url))))
        .reverse()
        .map(asField)
    this.mesh.visible = true
  }

  /** 지난 하루를 되풀이해 흘림. still이면 가장 새 장에 멈춤. 보이는 장의 차례(0이 가장 오래됨)를 돌려줌 */
  play(
    seconds: number,
    sun: readonly [number, number, number],
    still: boolean,
  ) {
    const last = this.pictures.length - 1
    if (!this.mesh.visible || last < 0) return undefined
    const at = still
      ? last
      : Math.min(last, (seconds % (last * PACE + REST)) / PACE)
    const from = Math.floor(at)
    const { uniforms } = this.mesh.material
    uniforms.uA.value = this.pictures[from]
    uniforms.uB.value = this.pictures[Math.min(last, from + 1)]
    uniforms.uShare.value = at - from
    uniforms.uMode.value = 0
    uniforms.uSun.value.set(...sun)
    return Math.round(at)
  }

  dispose() {
    for (const picture of this.pictures) picture.dispose()
    this.blank.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
