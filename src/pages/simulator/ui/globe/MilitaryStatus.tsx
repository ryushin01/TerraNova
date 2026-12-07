// 지구 아래의 위성·군사 요약 한 줄입니다(예: "위성 32기 · 전투기 편대 5개(20기) · 함대 2개(13척)").

import { SATELLITES } from '../../model/military/satellites'
import { useMilitary } from '../../model/military/store'
import { FLEETS, FLIGHTS } from '../../model/military/units'
import { useT } from '../i18n'

// 군사 위성 수. 목록은 바뀌지 않으므로 모듈을 불러올 때 한 번만 셉니다
const MILITARY_SATS = SATELLITES.filter((s) => s.use === 'military').length

/** 지금 보이게 켠 종류만 세어 요약합니다 */
export function MilitaryStatus() {
  const { t } = useT()
  // 어떤 종류를 켰는지(체크 상자의 상태)
  const layers = useMilitary((s) => s.layers)
  const sats =
    (layers.militarySat ? MILITARY_SATS : 0) +
    (layers.civilSat ? SATELLITES.length - MILITARY_SATS : 0)
  const flights = layers.flights ? FLIGHTS.length : 0
  const fleets = layers.fleets ? FLEETS.length : 0
  return (
    <p className="rounded-xs border border-line bg-panel px-3 py-1.5 text-xs text-ice">
      <span className="label-caps mr-2 text-muted">
        {t('mil.statusHeading')}
      </span>
      {t('mil.summary', {
        sats,
        flights,
        planes: layers.flights
          ? FLIGHTS.reduce((n, f) => n + f.aircraft.length, 0)
          : 0,
        fleets,
        ships: layers.fleets
          ? FLEETS.reduce((n, f) => n + f.ships.length, 0)
          : 0,
      })}
    </p>
  )
}
