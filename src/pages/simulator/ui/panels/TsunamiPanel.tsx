// 쓰나미 패널입니다: 해구와 지진 규모를 골라 쓰나미를 일으키고, 도시별 도착 시간·파도 높이·결과를 표로 보여 줍니다.

import { useState } from 'react'
import { TRENCHES } from '../../model/site/data'
import { EMPTY_TEXT, regionName, siteName, siteNote } from '../../model/text'
import { useWorldSampled } from '../../model/world/sampled'
import { useT } from '../i18n'
import { Button, RangeField, SelectField, StatusMessage } from '@/shared/ui'
import { formatNumber } from '@/shared/lib'

/** 결과별 글자색(큰 피해·작은 피해·막음) */
const OUTCOME_STYLE = {
  hit: 'text-danger',
  minor: 'text-warn',
  blocked: 'text-accent',
} as const

/** 쓰나미 패널 */
export function TsunamiPanel() {
  const { t, pick, locale } = useT()
  const selectedSiteId = useWorldSampled((s) => s.selectedSiteId)
  const tsunamis = useWorldSampled((s) => s.tsunamis)
  const select = useWorldSampled((s) => s.select)
  const triggerTsunami = useWorldSampled((s) => s.triggerTsunami)

  const [trenchId, setTrenchId] = useState(TRENCHES[0].id)
  const [magnitude, setMagnitude] = useState(9)
  const [result, setResult] = useState({ message: EMPTY_TEXT, ok: true })

  // 지구에서 해구를 고르면 패널의 선택이 따라갑니다(상태에 복사하지 않고 그릴 때 계산)
  const current =
    TRENCHES.find((tr) => tr.id === selectedSiteId)?.id ?? trenchId
  const trench = TRENCHES.find((tr) => tr.id === current) ?? TRENCHES[0]
  // 가장 최근 쓰나미(있으면 아래에 도달 표를 보여 줌). at(-1)은 배열의 마지막 항목
  const latest = tsunamis.at(-1)

  return (
    <div className="grid gap-5">
      {/* 해구 선택 */}
      <SelectField
        label={t('tsunami.source')}
        value={trench.id}
        onChange={(id) => {
          setTrenchId(id)
          select(id)
        }}
        options={TRENCHES.map((tr) => ({
          value: tr.id,
          label: siteName(tr, locale),
          group: regionName(tr.region, locale),
        }))}
        description={t('tsunami.note', {
          note: siteNote(trench, locale),
          m: trench.historicMagnitude,
        })}
      />
      {/* 지진 규모 슬라이더 */}
      <RangeField
        label={t('tsunami.magnitude')}
        min={7.5}
        max={9.5}
        step={0.1}
        value={magnitude}
        onChange={setMagnitude}
        valueText={t('common.magnitude', { m: magnitude.toFixed(1) })}
        description={t('tsunami.help')}
      />
      {/* 쓰나미를 일으키는 버튼 */}
      <Button
        variant="danger"
        onClick={() => {
          setResult(triggerTsunami(trench.id, magnitude))
          select(trench.id)
        }}
      >
        {t('tsunami.trigger', { name: siteName(trench, locale) })}
      </Button>
      <StatusMessage
        message={pick(result.message)}
        tone={result.ok ? 'info' : 'error'}
      />
      {latest ? (
        // 도달 표. 자료가 행과 열로 이루어진 진짜 표라 table을 씁니다. caption(표의 제목)은 화면에는 숨기고 낭독기만 읽게 합니다
        <section aria-labelledby="tsunami-impacts" className="grid gap-2">
          <h3 id="tsunami-impacts" className="label-caps">
            {t('tsunami.latest')}
          </h3>
          <div
            className="max-h-56 overflow-y-auto"
            tabIndex={0}
            role="region"
            aria-labelledby="tsunami-impacts"
          >
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t('tsunami.caption')}</caption>
              <thead className="label-caps">
                <tr>
                  <th scope="col" className="py-1 font-semibold">
                    {t('tsunami.col.city')}
                  </th>
                  <th scope="col" className="py-1 font-semibold">
                    {t('tsunami.col.arrival')}
                  </th>
                  <th scope="col" className="py-1 font-semibold">
                    {t('tsunami.col.height')}
                  </th>
                  <th scope="col" className="py-1 font-semibold">
                    {t('tsunami.col.result')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {latest.impacts.map((impact) => (
                  <tr key={impact.cityId} className="border-t border-line">
                    <th scope="row" className="py-1.5 font-normal">
                      {siteName(impact.cityId, locale)}
                    </th>
                    <td className="display-num">
                      {t('tsunami.hours', {
                        h: formatNumber(impact.arrivalHours, 1),
                      })}
                    </td>
                    <td className="display-num">
                      {formatNumber(impact.waveHeight, 1)}m
                    </td>
                    <td
                      className={`font-semibold ${OUTCOME_STYLE[impact.outcome]}`}
                    >
                      {t(`tsunami.outcome.${impact.outcome}`)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  )
}
