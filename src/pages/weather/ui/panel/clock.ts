// 그 자리의 시간대로 시각을 적습니다.

import { useMemo } from 'react'
import { numberLocale, useLocale } from '@/shared/i18n'
import type { Locale } from '@/shared/i18n'

/** 요일과 날짜: 2일 (토), Sat 2 */
export function dayName(time: number, locale: Locale, zone?: string) {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(numberLocale(locale), {
      timeZone: zone,
      ...options,
    }).format(time)
  return locale === 'en'
    ? `${part({ weekday: 'short' })} ${part({ day: 'numeric' })}`
    : part({ weekday: 'short', day: 'numeric' })
}

export function useClock(zone?: string) {
  const locale = useLocale((s) => s.locale)
  return useMemo(() => {
    const make = (options: Intl.DateTimeFormatOptions) => {
      const format = new Intl.DateTimeFormat(numberLocale(locale), {
        timeZone: zone,
        hourCycle: 'h23',
        ...options,
      })
      return (time: number) => format.format(time)
    }
    const hour = make({ hour: '2-digit' })
    const short = make({ hour: '2-digit', minute: '2-digit' })
    return {
      /** 07:46 */
      time: short,
      /** 18 */
      hour: (time: number) => hour(time).replace(/\D/g, ''),
      /** 1일 (금) */
      day: (time: number) => dayName(time, locale, zone),
      /** (금) */
      weekday: make({ weekday: 'short' }),
      /** 12월 3일 */
      date: make({ month: 'short', day: 'numeric' }),
      /** 1일 (금) 18:00 */
      full: (time: number) =>
        `${dayName(time, locale, zone)}${locale === 'en' ? ',' : ''} ${short(time)}`,
    }
  }, [zone, locale])
}
export type Clock = ReturnType<typeof useClock>
