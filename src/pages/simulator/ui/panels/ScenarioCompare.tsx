// 해수면 패널 안의 "2100년 시나리오 비교"입니다: 네 시나리오를 지금 상태에서 2100년까지 진행한 결과를 표 하나에 나란히 보여 줍니다.
// 해수면 칸에는 가장 높은 값에 맞춘 막대를 함께 그려 차이를 눈으로도 읽게 합니다(막대는 장식이라 낭독기에는 숫자만 읽힘).
// 처음에는 접혀 있고(<details>), 펼치면 사용자가 고른 시나리오의 줄에 "지금" 표시가 붙습니다.

import { useShallow } from 'zustand/react/shallow'
import { compareScenarios } from '../../model/world/compare'
import { SCENARIOS } from '../../model/world/scenario'
import { useWorldSampled } from '../../model/world/sampled'
import { useT } from '../i18n'
import { formatNumber, formatSigned } from '@/shared/lib'

/** 시나리오 비교 표 */
export function ScenarioCompare() {
  const { t, locale } = useT()
  const scenario = useWorldSampled((s) => s.scenario)
  // 비교에 쓰는 값만 골라 구독합니다. 객체를 새로 만들므로 useShallow로 "안의 값이 같으면 다시 그리지 않음"
  const world = useWorldSampled(
    useShallow((s) => ({
      year: s.year,
      seaLevel: s.seaLevel,
      structures: s.structures,
      eruptions: s.eruptions,
      impacts: s.impacts,
    })),
  )
  const outcomes = compareScenarios(world)
  // 막대 길이의 기준(가장 높은 해수면). 모두 0이면 0으로 나누지 않게 1로
  const maxSea = Math.max(1e-9, ...(outcomes ?? []).map((o) => o.seaLevel))

  return (
    <details className="text-sm">
      <summary className="label-caps min-h-11 cursor-pointer content-center">
        {t('compare.title')}
      </summary>
      <div className="mt-2 grid gap-2">
        {outcomes === null ? (
          <p className="text-muted">{t('compare.past')}</p>
        ) : (
          <>
            <p className="text-xs text-muted">{t('compare.help')}</p>
            <div
              className="overflow-x-auto"
              tabIndex={0}
              role="region"
              aria-label={t('compare.region')}
            >
              <table className="w-full text-left text-xs">
                <caption className="sr-only">{t('compare.caption')}</caption>
                <thead className="label-caps">
                  <tr>
                    <th scope="col" className="py-1 font-semibold">
                      {t('compare.col.scenario')}
                    </th>
                    <th scope="col" className="py-1 font-semibold">
                      {t('hud.sea')}
                    </th>
                    <th scope="col" className="py-1 font-semibold">
                      {t('history.temp')}
                    </th>
                    <th scope="col" className="py-1 font-semibold">
                      {t('hud.flooded')}
                    </th>
                    <th scope="col" className="py-1 font-semibold">
                      {t('compare.col.people')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {outcomes.map((o) => {
                    const current = o.scenario === scenario
                    return (
                      <tr key={o.scenario} className="border-t border-line">
                        <th scope="row" className="py-1.5 pr-2 font-normal">
                          {locale === 'en'
                            ? SCENARIOS[o.scenario].labelEn
                            : SCENARIOS[o.scenario].label}
                          {/* 고른 시나리오는 색뿐 아니라 "지금" 글자로도 알림 */}
                          {/* 앞의 공백은 낭독기가 "중간지금"으로 붙여 읽지 않게 함 */}
                          {current ? ' ' : null}
                          {current ? (
                            <span className="font-semibold text-accent">
                              {t('compare.current')}
                            </span>
                          ) : null}
                        </th>
                        <td className="display-num pr-2">
                          {formatSigned(o.seaLevel, 2)}m
                          <span
                            aria-hidden="true"
                            className="mt-1 block h-1 rounded-xs bg-accent"
                            style={{
                              width: `${Math.max(0, o.seaLevel / maxSea) * 100}%`,
                            }}
                          />
                        </td>
                        <td className="display-num pr-2">
                          {formatSigned(o.warming, 1)}°C
                        </td>
                        <td className="display-num pr-2">
                          {t('compare.cities', { count: o.floodedCities })}
                        </td>
                        <td className="display-num">
                          {formatNumber(o.displacedMillions, 1)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </details>
  )
}
