// 시간 되감기 조작입니다: 재생하며 1년마다 남긴 시점 중 하나를 골라 그때의 세계로 돌아갑니다(추이 그래프 아래).
// 고르기는 기기 기본 선택 상자(SelectField)라 키보드·낭독기·모바일 선택 화면이 그대로 됩니다.
// 되돌린 결과는 사건 기록(지구 위 role="status" 알림)으로 읽히므로 여기서 따로 알리지 않습니다.

import { useState } from 'react'
import { useWorldSampled } from '../../model/world/sampled'
import { useT } from '../i18n'
import { decimalYearToDate, formatSigned } from '@/shared/lib'
import { Button, SelectField } from '@/shared/ui'

/** 시점의 연·월 글(예: 2031.05) */
const monthLabel = (year: number) => {
  const d = decimalYearToDate(year)
  return `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/** 시간 되감기(접혀 있다가 펼침) */
export function RewindControl() {
  const { t } = useT()
  const checkpoints = useWorldSampled((s) => s.checkpoints)
  // 미션 중에는 저장소가 되돌리기를 막으므로 화면에서도 고르기 대신 안내를 보여 줌
  const inMission = useWorldSampled((s) => s.mission !== null)
  const rewindTo = useWorldSampled((s) => s.rewindTo)
  // 최근 시점이 위로 오게 뒤집어 보여 줌(대개 조금 전으로 돌아가고 싶으므로)
  const options = checkpoints
    .map((c) => ({
      // 선택 상자 값은 글자여야 해서 연도를 글자로(되돌릴 때 Number로 되돌림. 소수까지 그대로 왕복됨)
      value: String(c.year),
      label: t('rewind.option', {
        date: monthLabel(c.year),
        sea: formatSigned(c.seaLevel, 2),
      }),
    }))
    .reverse()
  // 사용자가 고른 값. 처음('')에는 아래에서 가장 최근 시점으로 봄
  const [picked, setPicked] = useState('')
  // 고른 값이 목록에서 사라졌으면(되돌리거나 솎아져서) 가장 최근 시점을 고른 것으로 봄
  const value = options.some((o) => o.value === picked)
    ? picked
    : (options[0]?.value ?? '')

  return (
    <details className="text-sm">
      <summary className="label-caps min-h-11 cursor-pointer content-center">
        {t('rewind.title')}
      </summary>
      {/* mt-2: 요약 줄의 초점 외곽선이 아래 글자를 덮지 않게 펼친 내용에만 여백 */}
      <div className="mt-2 grid gap-2">
        {inMission ? (
          <p className="text-muted">{t('rewind.mission')}</p>
        ) : options.length === 0 ? (
          <p className="text-muted">{t('rewind.empty')}</p>
        ) : (
          <>
            <SelectField
              label={t('rewind.point')}
              value={value}
              options={options}
              onChange={setPicked}
              description={t('rewind.help')}
            />
            <Button size="sm" onClick={() => rewindTo(Number(value))}>
              {t('rewind.button')}
            </Button>
          </>
        )}
      </div>
    </details>
  )
}
