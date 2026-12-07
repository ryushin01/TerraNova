// 추이 그래프에 세계 상태의 기록을 이어 주고, 그 아래에 시간 되감기(RewindControl)를 두는 얇은 컴포넌트입니다.
// 그래프(HistoryChart)는 값만 받아 그리는 부품으로 두고, 상태를 읽는 일은 여기서 합니다(스토리·테스트에서 그래프에 값을 직접 넣어 볼 수 있음).

import { useWorldSampled } from '../../model/world/sampled'
import { HistoryChart } from './HistoryChart'
import { RewindControl } from './RewindControl'

export function HistoryPanel() {
  const history = useWorldSampled((s) => s.history)
  return (
    <div className="grid gap-2">
      <HistoryChart points={history} />
      <RewindControl />
    </div>
  )
}
