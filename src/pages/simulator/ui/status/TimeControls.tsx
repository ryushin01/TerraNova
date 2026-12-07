// 시간 조절 영역입니다: 지금 날짜, 재생·일시정지, 처음으로, 재생 속도, 시각.

import { SPEEDS, isHourFrozen, utcHourOf } from '../../model/world/time'
import { useWorldSampled } from '../../model/world/sampled'
import type { SpeedId } from '../../model/world/time'
import { Button, ChoiceGroup, RangeField } from '@/shared/ui'
import { useT } from '../i18n'
import { decimalYearToDate, seasonKey } from '@/shared/lib'

/** 한 자리 숫자 앞에 0을 붙임(3 → "03") */
const pad = (n: number) => String(n).padStart(2, '0')

/** 소수 연도를 "2026.11.12 03:00" 모양의 글로(UTC) */
export function formatSimDate(year: number): string {
  const d = decimalYearToDate(year)
  return `${d.getUTCFullYear()}.${pad(d.getUTCMonth() + 1)}.${pad(d.getUTCDate())}`
}

/** 소수 시각(13.5)을 "13:30" 모양으로 */
function formatHour(hour: number): string {
  const h = Math.floor(hour) % 24
  const m = Math.floor((hour - Math.floor(hour)) * 60)
  return `${pad(h)}:${pad(m)}`
}

/** 시간 조절 */
export function TimeControls() {
  const { t } = useT()
  const year = useWorldSampled((s) => s.year)
  const running = useWorldSampled((s) => s.running)
  const speed = useWorldSampled((s) => s.speed)
  const heldHour = useWorldSampled((s) => s.heldHour)
  const setRunning = useWorldSampled((s) => s.setRunning)
  const setSpeed = useWorldSampled((s) => s.setSpeed)
  const setHour = useWorldSampled((s) => s.setHour)
  const reset = useWorldSampled((s) => s.reset)

  // 하루보다 빠른 속도에서는 시각이 고정됩니다(낮밤이 깜빡이지 않게). 그때는 기억해 둔 시각을, 아니면 날짜에서 읽은 시각을 보여 줍니다
  const frozen = isHourFrozen(speed)
  const hour = frozen ? heldHour : utcHourOf(year)
  // 한국 시각 = UTC + 9시간
  const kstHour = (hour + 9) % 24

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="grid">
          <span className="label-caps">{t('time.date')}</span>
          <span className="display-num text-3xl text-ice">
            {formatSimDate(year)}{' '}
            <span className="text-lg text-muted">{formatHour(hour)}</span>
          </span>
          <span className="text-xs text-muted">
            {t('time.season', {
              season: t(`season.${seasonKey(year)}`),
              kst: formatHour(kstHour),
            })}
          </span>
        </p>
        <div className="flex gap-2">
          <Button
            variant="primary"
            onClick={() => setRunning(!running)}
            className="min-w-28"
          >
            {running ? t('time.pause') : t('time.play')}
          </Button>
          <Button onClick={reset}>{t('time.reset')}</Button>
        </div>
      </div>
      <ChoiceGroup<SpeedId>
        legend={t('time.speed')}
        value={speed}
        onChange={setSpeed}
        columns={5}
        choices={SPEEDS.map((s) => ({
          value: s.id,
          label: t(`speed.${s.id}`),
        }))}
      />
      <RangeField
        label={t('time.hour')}
        min={0}
        max={23.75}
        step={0.25}
        value={Math.round(hour * 4) / 4}
        onChange={setHour}
        valueText={formatHour(hour)}
        description={frozen ? t('time.frozen') : t('time.moving')}
      />
    </div>
  )
}
