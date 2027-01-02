// 우주 지도에서 이어진 미션을 그 종류의 창으로.

import type { LatLon } from '@/shared/lib'
import type { Source } from '../../api/load'
import type { Run } from '../../model/mission'
import type { Places } from '../../model/places'
import type { Way } from '../globe/live'
import { AsteroidPanel } from './AsteroidPanel'
import { RescuePanel } from './RescuePanel'
import { StormPanel } from './StormPanel'
import { VoyagerPanel } from './VoyagerPanel'

export interface MissionProps<T extends Run> {
  run: T
  /** 층 창을 여는 동안 비켜 둠(고른 것은 그대로) */
  hidden: boolean
  source: Source
  places?: Places
  /** 내리거나 쏘아 올리기 시작함: 지구본이 그 자리로 다가가고 귀환선이나 로켓을 그림. 끝나면 false */
  onFall: (falling: boolean) => void
  /** 지구 위에 미션의 선을 그림 */
  onWays: (ways: readonly Way[]) => void
  /** 지구본을 그곳으로 돌림 */
  onShow: (place: LatLon) => void
  onClose: () => void
  /** 우주 지도에서 새로 시작 */
  onAgain: () => void
  /** 고른 값을 담아 우주 지도로 이어 감 */
  onLeave: (more: string) => void
}

export function MissionPanel({ run, ...rest }: MissionProps<Run>) {
  switch (run.mission) {
    case 'rescue':
      return <RescuePanel run={run} {...rest} />
    case 'storm':
      return <StormPanel run={run} {...rest} />
    case 'asteroid':
      return <AsteroidPanel run={run} {...rest} />
    case 'voyager':
      return <VoyagerPanel run={run} {...rest} />
  }
}
