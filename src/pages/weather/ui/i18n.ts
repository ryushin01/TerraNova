// 날씨 모드의 번역 훅. 문구 표는 messages.ts.

import { useMemo } from 'react'
import { interpolate, useLocale } from '@/shared/i18n'
import type { Params } from '@/shared/i18n'
import type { Text } from '../model/text'
import { MESSAGES } from './messages'

export type MessageKey = keyof typeof MESSAGES

export function useT() {
  const locale = useLocale((s) => s.locale)
  return useMemo(
    () => ({
      locale,
      t: (key: MessageKey, params?: Params) =>
        interpolate(MESSAGES[key][locale === 'en' ? 1 : 0], params),
      pick: (text: Text) => text[locale],
    }),
    [locale],
  )
}
export type T = ReturnType<typeof useT>
