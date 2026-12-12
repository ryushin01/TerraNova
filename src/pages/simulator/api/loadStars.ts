// 밤하늘의 별 자료(사이트 안의 작은 이진 파일)를 받아 오는 코드입니다. 지구가 보인 뒤 하늘 층(SkyLayer)이 부릅니다.

import { http } from '@/shared/api'
import { SKY_FILES } from '@/shared/config'
import { decodeStars } from '../model/sky'
import type { StarField } from '../model/sky'

/** 별 자료를 받아 해석합니다. 받지 못하거나 망가졌으면 오류를 던집니다(하늘 층은 그때 별 없이 그림) */
export async function loadStars(signal?: AbortSignal): Promise<StarField> {
  const response = await http.get(SKY_FILES.stars, {
    signal,
    throwHttpErrors: false,
  })
  if (!response.ok)
    throw new Error(`별 자료를 받지 못했습니다 (${response.status})`)
  return decodeStars(new Uint8Array(await response.arrayBuffer()))
}
