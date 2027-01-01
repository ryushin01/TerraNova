// 그 자리의 시간대로 시각을 적습니다.

import { useMemo } from 'react'
import { numberLocale, useLocale } from '@/shared/i18n'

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
    return {
      /** 07:46 */
      time: make({ hour: '2-digit', minute: '2-digit' }),
      /** 18 */
      hour: (time: number) => hour(time).replace(/\D/g, ''),
      /** 1일 (금) */
      day: make({ weekday: 'short', day: 'numeric' }),
      /** (금) */
      weekday: make({ weekday: 'short' }),
      /** 1일 (금) 18:00 */
      full: make({
        weekday: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    }
  }, [zone, locale])
}
export type Clock = ReturnType<typeof useClock>
