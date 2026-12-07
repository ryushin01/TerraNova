// 해수면 패널입니다: 배출 시나리오 고르기와 2100년 시나리오 비교, 해수면 직접 바꾸기, "이 빙하가 다 녹으면" 버튼, 침수 면적과 상승 속도, 영향을 받는 도시 목록.
//
// 패널들의 공통 규칙:
// - 상태는 useWorld가 아니라 useWorldSampled로 읽습니다(재생 중에도 0.1초에 한 번만 다시 그리게).
// - 계산은 직접 하지 않고 model의 순수 함수를 부릅니다. 패널은 "보여 주고, 사용자의 입력을 동작으로 넘기는" 일만 합니다.

import { useShallow } from 'zustand/react/shallow'
import { CITIES } from '../../model/site/data'
import { siteName } from '../../model/text'
import { SCENARIOS, baselineSeaLevel } from '../../model/world/scenario'
import { cityStates, summarize } from '../../model/world/selectors'
import { useWorldSampled } from '../../model/world/sampled'
import type { CityState } from '../../model/world/types'
import type { ScenarioId } from '../../model/world/scenario'
import { useT } from '../i18n'
import { ScenarioCompare } from './ScenarioCompare'
import { formatNumber } from '@/shared/lib'
import { Button, ChoiceGroup, RangeField } from '@/shared/ui'

/** "다 녹으면" 버튼들: 문구 키와 그때 오르는 해수면(m). 그린란드, 서남극, 남극 전체, 지구의 모든 얼음 */
const PRESETS = [
  { label: 'sea.preset.greenland', meters: 7.4 },
  { label: 'sea.preset.westAntarctica', meters: 3.3 },
  { label: 'sea.preset.antarctica', meters: 58 },
  { label: 'sea.preset.all', meters: 70 },
] as const

/** 도시 상태별 글자색. 색만으로 구별하지 않고 옆에 상태 이름(글)도 함께 보여 줍니다 */
const STATE_STYLE: Record<CityState, string> = {
  safe: 'text-muted',
  'at-risk': 'text-warn',
  protected: 'text-accent',
  flooded: 'text-danger',
}

/** 해수면 패널 */
export function SeaLevelPanel() {
  const { t, locale } = useT()
  // 필요한 값을 하나씩 골라 구독합니다. 값마다 따로 고르면, 그 값이 바뀔 때만 다시 그립니다
  const scenario = useWorldSampled((s) => s.scenario)
  const seaLevel = useWorldSampled((s) => s.seaLevel)
  const year = useWorldSampled((s) => s.year)
  const structures = useWorldSampled((s) => s.structures)
  const setScenario = useWorldSampled((s) => s.setScenario)
  const setSeaLevel = useWorldSampled((s) => s.setSeaLevel)
  const select = useWorldSampled((s) => s.select)

  // 요약 수치(침수 면적, 상승 속도 등). summarize가 매번 새 객체를 만들므로 useShallow로 "안의 값이 같으면 같은 것"으로 보게 합니다
  const summary = useWorldSampled(useShallow(summarize))
  // 도시 상태를 구해, 안전하지 않은 도시만 낮은 곳부터 늘어놓습니다(곧 잠길 순서)
  const states = cityStates({ seaLevel, structures, year })
  const watched = CITIES.filter((c) => states[c.id] !== 'safe').sort(
    (a, b) => a.elevation - b.elevation,
  )
  const scenarioLabel = (id: ScenarioId) =>
    locale === 'en' ? SCENARIOS[id].labelEn : SCENARIOS[id].label

  return (
    <div className="grid gap-6">
      {/* 배출 시나리오 선택. <ChoiceGroup<ScenarioId>>처럼 제네릭을 적어 값의 타입을 시나리오 이름으로 좁힙니다 */}
      <ChoiceGroup<ScenarioId>
        legend={t('sea.scenario')}
        value={scenario}
        onChange={setScenario}
        columns={2}
        choices={Object.values(SCENARIOS).map((s) => ({
          value: s.id,
          label: scenarioLabel(s.id),
          hint: t('sea.scenarioHint', { code: s.code, rise: s.rise2100 }),
        }))}
      />
      {/* 네 시나리오의 2100년 결과를 나란히(접혀 있다가 펼침) */}
      <ScenarioCompare />

      {/* 해수면 슬라이더. 값은 0.1m 단위로 반올림해 넘깁니다(슬라이더의 step과 맞춤) */}
      <RangeField
        label={t('sea.level')}
        min={0}
        max={80}
        step={0.1}
        value={Math.round(seaLevel * 10) / 10}
        onChange={setSeaLevel}
        valueText={`+${formatNumber(seaLevel, 2)} m`}
        description={t('sea.levelHelp')}
      />

      {/* "다 녹으면" 버튼들: 누르면 그 해수면으로 바로 바꿉니다 */}
      <div className="grid gap-2">
        <h3 className="label-caps">{t('sea.ifMelts')}</h3>
        <div className="grid grid-cols-2 gap-1.5">
          <Button
            size="sm"
            onClick={() =>
              setSeaLevel(baselineSeaLevel(2100, SCENARIOS[scenario]))
            }
          >
            {t('sea.preset.2100', { scenario: scenarioLabel(scenario) })}
          </Button>
          {PRESETS.map((preset) => (
            <Button
              key={preset.label}
              size="sm"
              onClick={() => setSeaLevel(preset.meters)}
            >
              {t(preset.label)} +{preset.meters}m
            </Button>
          ))}
        </div>
      </div>

      {/* 수치 둘(새로 잠긴 면적, 상승 속도). dl/dt/dd는 "이름과 값의 목록"을 나타내는 HTML 요소로, 낭독기가 짝지어 읽습니다 */}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xs border border-line bg-line">
        <div className="bg-panel-solid p-3">
          <dt className="label-caps">{t('sea.newlyFlooded')}</dt>
          <dd className="display-num text-xl">
            {/* 고도 자료를 아직 받지 못했으면(null) "계산 중"을 보여 줌 */}
            {summary.floodedAreaKm2 === null
              ? t('sea.calculating')
              : t('sea.area', {
                  area: formatNumber(summary.floodedAreaKm2 / 1000, 0),
                })}
          </dd>
        </div>
        <div className="bg-panel-solid p-3">
          <dt className="label-caps">{t('sea.rate')}</dt>
          <dd className="display-num text-xl">
            {t('sea.rateValue', {
              rate: formatNumber(summary.riseRateMmPerYear, 1),
            })}
          </dd>
        </div>
      </dl>

      {/* 영향을 받는 도시 목록. 도시를 누르면 지구가 그 도시로 돌아갑니다 */}
      <section aria-labelledby="sea-cities" className="grid gap-2">
        <h3 id="sea-cities" className="label-caps">
          {t('sea.affected', { count: watched.length })}
        </h3>
        {watched.length === 0 ? (
          <p className="text-sm text-muted">{t('sea.noneAffected')}</p>
        ) : (
          <ul className="grid max-h-56 gap-1 overflow-y-auto pr-1">
            {watched.map((city) => (
              <li key={city.id}>
                {/* 목록의 항목은 누를 수 있으므로 button으로 만듭니다(li에 클릭 핸들러를 달지 않음: 키보드로 누를 수 없게 됨) */}
                <button
                  type="button"
                  onClick={() => select(city.id)}
                  className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xs border border-line px-3 text-left text-sm hover:border-line-strong"
                >
                  <span>
                    {siteName(city, locale)}{' '}
                    <span className="text-xs text-muted">
                      {t('sea.elevation', { m: city.elevation })}
                    </span>
                  </span>
                  <span
                    className={`text-xs font-semibold ${STATE_STYLE[states[city.id]]}`}
                  >
                    {t(`city.${states[city.id]}`)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
