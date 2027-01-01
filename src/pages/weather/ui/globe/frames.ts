// 예보 그림을 시각마다 받아 텍스처로 바꾸고, 쓴 지 오래된 것부터 버립니다.

import {
  ClampToEdgeWrapping,
  LinearFilter,
  NoColorSpace,
  RepeatWrapping,
  Texture,
} from 'three'
import { http } from '@/shared/api'

/** 층 하나가 보통 53장이라 두 층을 통째로 재생해도 남을 만큼 */
const KEEP = 120

export function asField(image: ImageBitmap): Texture {
  const texture = new Texture(image)
  texture.colorSpace = NoColorSpace
  texture.wrapS = RepeatWrapping
  texture.wrapT = ClampToEdgeWrapping
  texture.minFilter = LinearFilter
  texture.magFilter = LinearFilter
  texture.generateMipmaps = false
  // ImageBitmap은 받을 때 이미 뒤집어 두므로 three가 또 뒤집지 않게 함
  texture.flipY = false
  texture.needsUpdate = true
  return texture
}

export async function loadBitmap(
  url: string,
  flip = true,
): Promise<ImageBitmap> {
  const body = await http.get(url).blob()
  // 밝기가 곧 값이므로 브라우저가 색을 보정하거나 투명도를 곱하지 않게 함
  return createImageBitmap(body, {
    imageOrientation: flip ? 'flipY' : 'from-image',
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  })
}

export class Frames {
  private readonly ready = new Map<string, Texture>()
  private readonly waiting = new Map<string, Promise<void>>()
  private readonly base: string
  private readonly onReady: () => void
  constructor(base: string, onReady: () => void) {
    this.base = base
    this.onReady = onReady
  }

  /** 있으면 바로, 없으면 받기 시작하고 undefined */
  get(source: string, step: number): Texture | undefined {
    const key = `${source}/${step}`
    const found = this.ready.get(key)
    if (found) {
      // 방금 쓴 것을 맨 뒤로 옮겨 오래된 순서를 지킴
      this.ready.delete(key)
      this.ready.set(key, found)
      return found
    }
    if (!this.waiting.has(key))
      this.waiting.set(
        key,
        loadBitmap(`${this.base}f/${key}.webp`)
          .then((image) => {
            this.ready.set(key, asField(image))
            this.trim()
            this.onReady()
          })
          // 끊기면 다음에 부를 때 다시 받음
          .catch(() => {
            setTimeout(() => this.waiting.delete(key), 3000)
          })
          .then(() => {
            if (this.ready.has(key)) this.waiting.delete(key)
          }),
      )
    return undefined
  }

  private trim() {
    for (const [key, texture] of this.ready) {
      if (this.ready.size <= KEEP) return
      texture.dispose()
      this.ready.delete(key)
    }
  }

  dispose() {
    for (const texture of this.ready.values()) texture.dispose()
    this.ready.clear()
  }
}
