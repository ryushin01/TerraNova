// 위성·군사 패널입니다: 지구에 보일 종류를 고르고, 위성·편대·함대를 골라 지금 정보를 보고(고도, 속도, 대형), 훈련 장면을 켜고 끕니다.

import { useId, useState } from 'react'
import {
  formationKey,
  useExerciseReports,
  useHoldText,
  useSceneText,
} from '../globe/ExerciseStatus'
import { EXERCISES, EXERCISE_IDS } from '../../model/military/exercise'
import type { ExerciseId } from '../../model/military/exercise'
import { formatNumber, useInterval } from '@/shared/lib'
import { SelectField, StatusMessage } from '@/shared/ui'
import {
  MILITARY_UNITS,
  findUnit,
  satelliteTime,
} from '../../model/military/catalog'
import type { MilitaryUnit } from '../../model/military/catalog'
import {
  groupDrill,
  machToMs,
  KNOT_MS,
  satelliteNow,
} from '../../model/military/motion'
import {
  EARTH_RADIUS_KM,
  orbitState,
  orbitalPeriod,
  subPoint,
} from '../../model/military/orbit'
import {
  MILITARY_LAYERS,
  militaryClock,
  useMilitary,
} from '../../model/military/store'
import { AIRCRAFT, SHIPS } from '../../model/military/units'
import type { ShipClass } from '../../model/military/units'
import { useT } from '../i18n'

/**
 * 군사 화면 시계를 1초마다 읽는 훅. 시계는 3D 장면이 매 프레임 올리지만(상태 저장소 밖), 패널의 숫자는 1초에 한 번만 바뀌면 충분합니다.
 * 가려진 탭에서는 <Activity>가 이 타이머도 쉬게 합니다
 */
function useMilitaryTime() {
  const [t, setT] = useState(() => militaryClock.t)
  useInterval(() => setT(militaryClock.t), 1000)
  return t
}

/** km 값을 반올림해 쉼표를 넣은 글로 */
const km = (v: number) => formatNumber(Math.round(v), 0)

/** 초 → "1시간 35분" 같은 주기 글. t의 타입 `ReturnType<typeof useT>['t']`는 "useT가 돌려주는 것의 t 필드의 타입"이라는 뜻입니다 */
function period(sec: number, t: ReturnType<typeof useT>['t']) {
  const total = Math.round(sec / 60)
  const h = Math.floor(total / 60)
  const m = total % 60
  return h > 0 ? t('mil.periodValue', { h, m }) : t('mil.periodMinutes', { m })
}

/** 위도·경도를 글로 */
const latLonText = (lat: number, lon: number) =>
  `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}`

/** 고른 개체의 "지금 정보" 줄들을 만드는 훅. 위성이면 궤도·고도·속도·주기·지금 위치, 편대·함대면 기종·속도·대형·다음 전환까지 남은 시간 */
function useFacts(unit: MilitaryUnit, screenSec: number) {
  const { t, pick } = useT()
  const facts: Array<[string, string]> = []
  let status = ''
  if (unit.kind === 'satellite') {
    const sat = unit.satellite
    const { aKm, e } = sat.elements
    const now = satelliteNow(sat, satelliteTime(screenSec))
    const pos = orbitState(sat.elements, satelliteTime(screenSec)).position
    const ground = subPoint(pos, satelliteTime(screenSec))
    facts.push(
      [
        t('mil.kind'),
        `${t(`mil.use.${sat.use}`)} · ${t(`mil.role.${sat.role}`)}`,
      ],
      [t('mil.orbit'), t(`mil.orbit.${sat.orbit}`)],
      [
        t('mil.altitude'),
        e > 0.01
          ? t('mil.altitudeRange', {
              perigee: km(aKm * (1 - e) - EARTH_RADIUS_KM),
              apogee: km(aKm * (1 + e) - EARTH_RADIUS_KM),
            })
          : `${km(aKm - EARTH_RADIUS_KM)} km`,
      ],
      [t('mil.altitudeNow'), `${km(now.altitudeKm)} km`],
      [t('mil.inclination'), `${sat.elements.iDeg.toFixed(1)}°`],
      [t('mil.period'), period(orbitalPeriod(aKm), t)],
      [t('mil.speed'), t('mil.speedKms', { v: now.speedKms.toFixed(2) })],
      [t('mil.subPoint'), latLonText(ground.lat, ground.lon)],
      [t('mil.source'), sat.source ?? t('mil.generic')],
    )
    return { facts, status }
  }
  const drill = groupDrill(unit.group, screenSec)
  const name = (f: string) => t(formationKey(f))
  status =
    drill.u > 0
      ? t('mil.changing', { from: name(drill.from), to: name(drill.to) })
      : t('mil.holding', { name: name(drill.from) })
  if (unit.kind === 'flight') {
    const f = unit.flight
    const types = [...new Set(f.aircraft)]
    facts.push(
      [t('mil.area'), pick(f.area)],
      [
        t('mil.aircraft'),
        types
          .map((a) => `${pick(AIRCRAFT[a].name)} (${AIRCRAFT[a].family})`)
          .join(' · '),
      ],
      [
        t('mil.features'),
        types.map((a) => pick(AIRCRAFT[a].features)).join(' / '),
      ],
      [t('mil.count'), t('mil.planes', { n: f.aircraft.length })],
      [t('mil.altitude'), `${f.altitudeKm} km`],
      [
        t('mil.speed'),
        t('mil.cruise', {
          mach: f.mach.toFixed(2),
          kmh: km(machToMs(f.mach, f.altitudeKm) * 3.6),
        }),
      ],
    )
  } else {
    const f = unit.fleet
    const counts = new Map<ShipClass, number>()
    for (const s of f.ships) counts.set(s.ship, (counts.get(s.ship) ?? 0) + 1)
    facts.push(
      [t('mil.area'), pick(f.area)],
      [
        t('mil.composition'),
        [...counts]
          .map(([k, n]) => `${pick(SHIPS[k].name)} ${n} (${SHIPS[k].family})`)
          .join(' · '),
      ],
      [t('mil.count'), t('mil.ships', { n: f.ships.length })],
      [
        t('mil.speed'),
        t('mil.knots', { kn: f.knots, kmh: km(f.knots * KNOT_MS * 3.6) }),
      ],
    )
  }
  facts.push([
    t('mil.formation'),
    drill.u > 0 ? `${name(drill.from)} → ${name(drill.to)}` : name(drill.from),
  ])
  if (drill.u === 0)
    facts.push([
      t('mil.nextChange'),
      t('mil.seconds', { s: Math.ceil(drill.untilNext) }),
    ])
  return { facts, status }
}

/** 고른 개체의 정보 카드 */
function UnitCard({ unit }: { unit: MilitaryUnit }) {
  const { t, pick } = useT()
  const id = useId()
  const screenSec = useMilitaryTime()
  // 그 개체의 종류(와 훈련 장면)가 지금 켜져 있는지
  const visible = useMilitary(
    (s) =>
      s.enabled &&
      s.layers[unit.layer] &&
      (!unit.exercise || s.exercises[unit.exercise]),
  )
  const { facts, status } = useFacts(unit, screenSec)
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="grid gap-2 rounded-xs border border-line p-3"
    >
      <h3
        id={`${id}-title`}
        className="font-display text-base font-semibold text-ice"
      >
        {pick(unit.name)}
      </h3>
      {!visible ? (
        <p className="text-sm text-warn">{t('mil.hiddenLayer')}</p>
      ) : null}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="text-ice">{value}</dd>
          </div>
        ))}
      </dl>
      {unit.kind !== 'satellite' ? <StatusMessage message={status} /> : null}
    </section>
  )
}

/** 훈련 장면의 설명 문구 키 */
const SCENE_DESC: Record<ExerciseId, 'ex.korea.desc' | 'ex.pacific.desc'> = {
  korea: 'ex.korea.desc',
  pacific: 'ex.pacific.desc',
}

/** 훈련 장면 영역: 장면마다 켜고 끄는 체크 상자와 지금 진행 요약. 재해로 비행을 멈추거나 장면을 옮기면 화면 낭독기에 알립니다 */
function ExerciseSection() {
  const { t, pick } = useT()
  const id = useId()
  const enabled = useMilitary((s) => s.enabled)
  const exercises = useMilitary((s) => s.exercises)
  const setExercise = useMilitary((s) => s.setExercise)
  const reports = useExerciseReports()
  const holds = useHoldText()
  const sceneText = useSceneText()

  // 알림은 "멈춤·옮김"이 바뀔 때만 냅니다. 1초마다 바뀌는 대형·헬기 단계까지 알리면 낭독기가 쉴 새 없이 떠듭니다.
  // 그래서 멈춤 까닭만 모아 하나의 글자(holdKey)로 만들고, 이 글자가 달라졌을 때만 처리합니다
  const holdKey = reports
    .map((r) => (r.on ? holds(r).join(' · ') : '-'))
    .join('|')
  // "그리는 도중에 상태를 맞추는" 패턴: 지난번에 본 값(seen)과 지금 값이 다르면 그 자리에서 setState를 부릅니다.
  // 이펙트에서 하면 한 번 더 그린 뒤에야 바뀌어 한 박자 늦지만, 그리는 중에 하면 React가 곧바로 다시 그려 어긋난 화면이 보이지 않습니다.
  // (조건 없이 부르면 무한 반복이 되므로, 반드시 "달라졌을 때만" 부릅니다)
  const [seen, setSeen] = useState(holdKey)
  const [announce, setAnnounce] = useState('')
  if (seen !== holdKey) {
    const before = seen.split('|')
    // 장면마다 지난번과 달라진 것만 고릅니다: 새 까닭이 생겼으면 그 까닭을, 까닭이 사라졌으면 "재개"를 알림
    const changed = reports.flatMap((r, k) => {
      const now = r.on ? holds(r).join(' · ') : '-'
      if (!r.on || now === before[k]) return []
      return [
        now
          ? `${pick(r.name)}: ${now}`
          : t('ex.resumed', { name: pick(r.name) }),
      ]
    })
    setSeen(holdKey)
    if (changed.length > 0)
      setAnnounce(t('ex.changed', { list: changed.join(', ') }))
  }

  return (
    <section aria-labelledby={`${id}-ex`} className="grid gap-2">
      <h3 id={`${id}-ex`} className="label-caps">
        {t('ex.heading')}
      </h3>
      <p className="text-xs leading-relaxed text-muted">{t('ex.intro')}</p>
      <fieldset className="grid gap-1" disabled={!enabled}>
        <legend className="sr-only">{t('ex.heading')}</legend>
        {EXERCISE_IDS.map((scene) => (
          <div key={scene} className="grid gap-0.5">
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ice">
              <input
                type="checkbox"
                checked={exercises[scene]}
                onChange={(event) => setExercise(scene, event.target.checked)}
                aria-describedby={`${id}-${scene}-desc`}
                className="size-5 accent-accent"
              />
              {pick(EXERCISES[scene].name)}
            </label>
            <p id={`${id}-${scene}-desc`} className="pl-7 text-xs text-muted">
              {t(SCENE_DESC[scene])}
            </p>
          </div>
        ))}
      </fieldset>
      <ul
        className="grid gap-1 text-sm text-ice"
        aria-label={t('ex.statusHeading')}
      >
        {reports.some((r) => r.on) ? (
          reports
            .filter((r) => r.on)
            .map((r) => <li key={r.id}>{sceneText(r)}</li>)
        ) : (
          <li className="text-muted">{t('ex.none')}</li>
        )}
      </ul>
      <p className="text-xs text-muted">{t('ex.compact')}</p>
      <StatusMessage message={announce} />
    </section>
  )
}

/** 개체 선택 상자의 묶음 이름(위성·편대·함대) */
const GROUP_LABEL = {
  militarySat: 'mil.layer.militarySat',
  civilSat: 'mil.layer.civilSat',
  flights: 'mil.layer.flights',
  fleets: 'mil.layer.fleets',
} as const

/** 위성·군사 패널 */
export function MilitaryPanel() {
  const { t, pick } = useT()
  const id = useId()
  const enabled = useMilitary((s) => s.enabled)
  const layers = useMilitary((s) => s.layers)
  const selectedId = useMilitary((s) => s.selectedId)
  const setEnabled = useMilitary((s) => s.setEnabled)
  const setLayer = useMilitary((s) => s.setLayer)
  const select = useMilitary((s) => s.select)
  const unit = findUnit(selectedId)

  return (
    <div className="grid gap-5">
      <section aria-labelledby={`${id}-heading`} className="grid gap-2">
        <h2
          id={`${id}-heading`}
          className="font-display text-lg font-semibold text-ice"
        >
          {t('mil.heading')}
        </h2>
        <p className="text-sm text-muted">{t('mil.intro')}</p>
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm text-ice">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
            className="size-5 accent-accent"
          />
          {t('mil.showAll')}
        </label>
      </section>

      <fieldset className="grid gap-1" disabled={!enabled}>
        <legend className="label-caps mb-1">{t('mil.layers')}</legend>
        <div className="grid grid-cols-2 gap-x-3">
          {MILITARY_LAYERS.map((layer) => (
            <label
              key={layer}
              className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ice"
            >
              <input
                type="checkbox"
                checked={layers[layer]}
                onChange={(event) => setLayer(layer, event.target.checked)}
                className="size-5 accent-accent"
              />
              {t(GROUP_LABEL[layer])}
            </label>
          ))}
        </div>
      </fieldset>

      <ExerciseSection />

      <SelectField
        label={t('mil.pick')}
        value={selectedId ?? ''}
        onChange={(value) => select(value || null)}
        description={t('mil.pickHelp')}
        options={[
          { value: '', label: t('mil.pickNone') },
          ...MILITARY_UNITS.map((u) => ({
            value: u.id,
            label: pick(u.name),
            group: u.exercise
              ? pick(EXERCISES[u.exercise].name)
              : t(GROUP_LABEL[u.layer]),
          })),
        ]}
      />

      {unit ? <UnitCard key={unit.id} unit={unit} /> : null}

      <section aria-labelledby={`${id}-scale`} className="grid gap-1">
        <h3 id={`${id}-scale`} className="label-caps">
          {t('mil.scaleHeading')}
        </h3>
        <p className="text-xs leading-relaxed text-muted">{t('mil.scale')}</p>
      </section>
    </div>
  )
}
