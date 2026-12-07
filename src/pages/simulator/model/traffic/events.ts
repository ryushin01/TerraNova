// 재해가 운항에 미친 영향을 한 문장으로 만드는 파일입니다(예: "운항 영향: 항공기 우회 3편, 선박 대기 2척.").

import { compose, num } from '../text'
import type { Text } from '../text'
import type { TrafficSummary } from './summary'

/**
 * 재해 전과 후의 운항 요약을 비교해, 늘어난 우회·결항·대기와 새로 생긴 발사 보류를 한 문장으로 만듭니다.
 * 변화가 없으면 null. 이 문장은 재해 기록 끝에 붙어, 사건 알림으로 화면 낭독기가 함께 읽습니다
 */
export function trafficImpactText(
  before: TrafficSummary,
  after: TrafficSummary,
): Text | null {
  // 늘어난 수만 봅니다(줄어든 것은 0으로). 이미 우회 중이던 것을 다시 알리지 않으려는 것
  const rerouted = Math.max(0, after.rerouted - before.rerouted)
  const cancelled = Math.max(0, after.cancelled - before.cancelled)
  const waiting = Math.max(0, after.waiting - before.waiting)
  const launch = after.launchHold && !before.launchHold
  if (!rerouted && !cancelled && !waiting && !launch) return null
  // 한국어와 영어는 수를 세는 방식이 달라 틀을 따로 만듭니다(한국어 "3편", 영어는 단수·복수 flight/flights)
  return compose((l) => {
    const parts: string[] = []
    if (l === 'ko') {
      const flights = [
        rerouted && `우회 ${num(rerouted, l)}편`,
        cancelled && `결항 ${num(cancelled, l)}편`,
      ].filter(Boolean)
      if (flights.length) parts.push(`항공기 ${flights.join(' · ')}`)
      if (waiting) parts.push(`선박 대기 ${num(waiting, l)}척`)
      if (launch) parts.push('우주왕복선 발사 보류')
      return `운항 영향: ${parts.join(', ')}.`
    }
    // 영어 복수형: 1이면 그대로, 아니면 s를 붙임
    const plural = (n: number, word: string) =>
      `${num(n, l)} ${word}${n === 1 ? '' : 's'}`
    const flights: string[] = []
    if (rerouted) flights.push(`${plural(rerouted, 'flight')} rerouted`)
    if (cancelled)
      flights.push(
        rerouted
          ? `${num(cancelled, l)} cancelled`
          : `${plural(cancelled, 'flight')} cancelled`,
      )
    if (flights.length) parts.push(flights.join(' · '))
    if (waiting) parts.push(`${plural(waiting, 'ship')} holding`)
    if (launch) parts.push('shuttle launch on hold')
    return `Traffic: ${parts.join(', ')}.`
  })
}
