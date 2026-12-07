// 오늘의 지구에서 쓰는 날짜·숫자 서식입니다.

import type { Locale } from '@/shared/i18n'

/**
 * 시각을 UTC 기준 글로: 한국어 "11월 20일 21:00", 영어 "Nov 20, 21:00".
 * 지진 시각은 전 세계 공통인 UTC로 보여 줍니다. hourCycle: 'h23'은 0~23시 표기(자정이 24:00으로 나오지 않게)
 */
export function formatUtc(ms: number, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'ko' ? 'ko-KR' : 'en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(ms)
}

/** Kp를 소수 한 자리로(NOAA는 1/3 단위로 냄: 4.67 → "4.7") */
export const formatKp = (kp: number) => kp.toFixed(1)
