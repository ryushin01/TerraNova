// 지구 아래의 '오늘의 지구' 요약 한 줄입니다(자료 기준 시각, 지난 7일 지진 수와 가장 큰 규모, 지금 Kp와 등급).

import { useState } from 'react'
import { useToday } from '../../model/today/store'
import { kpLevel, summarizeToday } from '../../model/today/today'
import { useT } from '../i18n'
import { formatKp, formatUtc } from '../todayFormat'

/** 오늘의 지구 요약. 자료를 아직 받지 못했으면 그리지 않습니다 */
export function TodayStatus() {
  const { t, locale } = useT()
  const data = useToday((s) => s.data)
  const fromSnapshot = useToday((s) => s.fromSnapshot)
  // 화면을 연 시각(그리는 중에 Date.now()를 부르지 않게 처음 한 번만)
  const [now] = useState(() => Date.now())
  if (!data) return null
  const summary = summarizeToday(data, now)
  // 지금 Kp. 자료가 없으면 0으로(`?.`와 `??`를 함께: 값이 없을 수 있는 길을 안전하게 지나가고 기본값을 줌)
  const kp = summary.kpNow?.kp ?? 0
  return (
    <p className="rounded-xs border border-line bg-panel px-3 py-2 text-xs text-ice">
      {t('today.summary', {
        asOf: t('today.asOf', {
          time: formatUtc(Date.parse(data.fetchedAt), locale),
        }),
        n: summary.quakeCount,
        mag: summary.largest ? summary.largest.mag.toFixed(1) : '-',
        kp: formatKp(kp),
        // t(`today.level.${…}`): 등급 이름으로 문구 키를 조립. 조립한 키도 MessageKey 타입에 있는지 타입스크립트가 확인합니다(템플릿 리터럴 타입)
        level: t(`today.level.${kpLevel(kp)}`),
      })}
      {/* 사이트 자료를 받지 못해 내장 스냅숏을 보여 주는 중이면 그 사실을 덧붙임(옛 자료임을 숨기지 않음) */}
      {fromSnapshot ? ` · ${t('today.snapshotShort')}` : ''}
      {/* 사이트 자료가 오래 갱신되지 않았으면 짧게 덧붙임(자세한 안내는 '오늘' 패널) */}
      {!fromSnapshot && summary.stale ? ` · ${t('today.staleShort')}` : ''}
    </p>
  )
}
