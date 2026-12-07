// 미션이 끝났을 때 결과를 보여 주는 모달 대화상자입니다.
// HTML의 <dialog> 요소를 씁니다. showModal()로 열면 브라우저가 알아서 해 줍니다:
// 초점을 대화상자 안에 가두고, Escape로 닫고, 닫으면 열기 전의 요소로 초점을 돌려주고, 뒤 화면을 조작할 수 없게 합니다.
// 직접 만들면 빠뜨리기 쉬운 접근성 동작들입니다.

import { useEffect, useId, useRef, useState } from 'react'
import type { Mission } from '../../model/world/missions'
import { toSnapshot } from '../../model/world/snapshot'
import { useWorld } from '../../model/world/store'
import { useWorldSampled } from '../../model/world/sampled'
import { warming } from '../../model/world/engine'
import { shareUrl } from './ScenarioShare'
import { formatSimDate } from './TimeControls'
import { Button, StatusMessage } from '@/shared/ui'
import { useT } from '../i18n'
import type { MessageKey } from '../i18n'
import { cn, formatBillions, formatSigned } from '@/shared/lib'

/** 미션 결과 대화상자 */
export function MissionResultDialog({ mission }: { mission: Mission }) {
  const { t, pick } = useT()
  // dialog 요소의 ref(showModal·close를 부르려고)와, 제목·설명을 대화상자에 이어 줄 id
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()
  const status = useWorldSampled((s) => s.mission?.status ?? 'active')
  // 지난번 상태를 기억해 "바뀐 순간"을 알아냅니다
  const previous = useRef(status)
  const [copy, setCopy] = useState<{ key: MessageKey | null; ok: boolean }>({
    key: null,
    ok: true,
  })

  useEffect(() => {
    // 진행 중 → 끝남으로 "바뀐 순간"에만 엽니다. 이미 끝난 미션이 있는 상태를 불러왔을 때는 열지 않습니다
    if (previous.current === 'active' && status !== 'active') {
      const dialog = ref.current
      if (dialog && !dialog.open) dialog.showModal()
    }
    previous.current = status
  }, [status])

  // 결과에 보여 줄 값들. 이 값들은 대화상자가 열려 있는 동안 바뀌지 않으므로(재생이 멈춤) 구독하지 않고 getState()로 읽습니다
  const state = useWorld.getState()
  const result = mission.evaluate(state)
  const startYear = state.history[0]?.year ?? state.year
  const stats: Array<[string, string]> = [
    [
      t('result.period'),
      `${formatSimDate(startYear)} → ${formatSimDate(state.year)}`,
    ],
    [t('result.spent'), formatBillions(state.spent)],
    [t('result.structures'), t('hud.count', { n: state.structures.length })],
    [t('result.surges'), t('result.times', { n: state.stormDamage })],
    [t('hud.flooded'), t('hud.count', { n: state.floodedCityIds.length })],
    [
      t('result.seaTemp'),
      `${formatSigned(state.seaLevel, 2)}m · ${formatSigned(warming(state), 2)}°C`,
    ],
  ]
  const success = status === 'success'

  // 결과를 클립보드에 복사. 클립보드는 브라우저가 막을 수 있어(권한, 보안 연결 아님) 실패하면 그 사실을 알립니다
  const copyResult = async () => {
    const lines = [
      `TerraNova · ${t(success ? 'result.success' : 'result.failure')}: ${pick(mission.title)}`,
      pick(result.detail),
      ...stats.map(([k, v]) => `${k}: ${v}`),
      shareUrl(toSnapshot(useWorld.getState()), window.location.href),
    ]
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopy({ ok: true, key: 'result.copied' })
    } catch {
      setCopy({ ok: false, key: 'result.copyBlocked' })
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xs border border-line-strong bg-panel-solid p-5 text-ice backdrop:bg-black/70"
    >
      <h2 id={titleId} className="font-display text-xl font-semibold">
        {t(success ? 'result.success' : 'result.failure')}
        <span className="mt-1 block text-sm font-normal text-muted">
          {pick(mission.title)}
        </span>
      </h2>
      <p
        id={descId}
        className={cn('mt-3 text-sm', success ? 'text-safe' : 'text-danger')}
      >
        {pick(result.detail)}
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xs border border-line bg-line text-sm">
        {stats.map(([k, v]) => (
          <div key={k} className="bg-panel-solid p-2.5">
            <dt className="label-caps">{k}</dt>
            <dd className="display-num mt-0.5">{v}</dd>
          </div>
        ))}
      </dl>
      <StatusMessage
        className="mt-3"
        message={copy.key ? t(copy.key) : ''}
        tone={copy.ok ? 'info' : 'error'}
      />
      <div className="mt-3 flex justify-end gap-2">
        <Button onClick={copyResult}>{t('result.copy')}</Button>
        <Button variant="primary" onClick={() => ref.current?.close()}>
          {t('result.close')}
        </Button>
      </div>
    </dialog>
  )
}
