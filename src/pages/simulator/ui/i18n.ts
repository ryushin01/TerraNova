// 화면 문구를 지금 언어로 꺼내 쓰는 훅입니다.

import { useCallback } from 'react'
import { interpolate, useLocale } from '@/shared/i18n'
import type { Locale, Params } from '@/shared/i18n'
import type { Text } from '../model/text'
import { MESSAGES } from './messages'

/**
 * 문구 키의 타입. `keyof typeof MESSAGES`는 MESSAGES 객체의 키 이름들을 유니온 타입으로 뽑습니다.
 * 덕분에 t('page.titel')처럼 오타를 내면 컴파일할 때 잡히고, 편집기가 키를 자동 완성해 줍니다
 */
export type MessageKey = keyof typeof MESSAGES

/** 키의 [한국어, 영어] 쌍에서 언어에 맞는 쪽을 골라 값을 끼워 넣습니다 */
function translate(locale: Locale, key: MessageKey, params?: Params): string {
  const [ko, en] = MESSAGES[key]
  return interpolate(locale === 'en' ? en : ko, params)
}

/**
 * 화면 문구 번역 훅. 돌려주는 것:
 * - t('키', { 값 }): 문구 표(messages.ts)에서 지금 언어의 글
 * - pick({ ko, en }): 두 언어를 함께 담은 글(사건 기록 등)에서 지금 언어의 글
 * - locale: 지금 언어
 */
export function useT() {
  const locale = useLocale((s) => s.locale)
  // useCallback: 언어가 바뀔 때만 새 함수를 만듭니다. t를 의존성으로 쓰는 이펙트·메모가 쓸데없이 다시 돌지 않습니다
  const t = useCallback(
    (key: MessageKey, params?: Params) => translate(locale, key, params),
    [locale],
  )
  const pick = useCallback((text: Text) => text[locale], [locale])
  return { t, pick, locale }
}
