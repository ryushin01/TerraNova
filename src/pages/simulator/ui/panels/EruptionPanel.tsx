// 화산 패널입니다: 화산과 폭발 지수(VEI)를 고르고, 화산재가 미칠 범위를 미리 본 뒤, 분화시킵니다.

import { useState } from 'react'
import { VOLCANOES } from '../../model/site/data'
import {
  EMPTY_TEXT,
  nameList,
  siteName,
  siteNote,
  regionName,
} from '../../model/text'
import {
  ashRadiusKm,
  citiesWithin,
  effectiveVei,
} from '../../model/world/engine'
import { useWorldSampled } from '../../model/world/sampled'
import { useT } from '../i18n'
import { Button, RangeField, SelectField, StatusMessage } from '@/shared/ui'

/** 화산 패널 */
export function EruptionPanel() {
  const { t, pick, locale } = useT()
  const selectedSiteId = useWorldSampled((s) => s.selectedSiteId)
  const structures = useWorldSampled((s) => s.structures)
  const year = useWorldSampled((s) => s.year)
  const select = useWorldSampled((s) => s.select)
  const triggerEruption = useWorldSampled((s) => s.triggerEruption)

  // 이 패널만 쓰는 값은 컴포넌트의 상태로 둡니다: 고른 화산, 폭발 지수, 마지막 결과 글
  const [volcanoId, setVolcanoId] = useState(VOLCANOES[0].id)
  const [vei, setVei] = useState(6)
  const [result, setResult] = useState({ message: EMPTY_TEXT, ok: true })

  // 지구에서 화산을 직접 고르면 패널의 선택도 그 화산을 따라갑니다.
  // "따라가는 값"을 상태에 복사하지 않고 그릴 때 계산하는 것이 요령입니다(이펙트로 상태를 맞추면 한 박자 늦고 꼬이기 쉬움)
  const current =
    VOLCANOES.find((v) => v.id === selectedSiteId)?.id ?? volcanoId
  const volcano = VOLCANOES.find((v) => v.id === current) ?? VOLCANOES[0]
  // 미리 보기: 감압 시설이 있으면 약해진 폭발 지수, 화산재 반경, 그 안의 도시
  const effective = effectiveVei(volcano.id, vei, structures, year)
  const radius = ashRadiusKm(effective)
  const nearby = citiesWithin(volcano, radius)
  const name = siteName(volcano, locale)

  return (
    <div className="grid gap-5">
      {/* 화산 선택. 고르면 패널의 상태를 바꾸고(setVolcanoId) 지구도 그 화산으로 돌립니다(select). group으로 권역별로 묶어 보여 줍니다 */}
      <SelectField
        label={t('volcano.label')}
        value={volcano.id}
        onChange={(id) => {
          setVolcanoId(id)
          select(id)
        }}
        options={VOLCANOES.map((v) => ({
          value: v.id,
          label: siteName(v, locale),
          group: regionName(v.region, locale),
        }))}
        description={t('volcano.note', {
          note: siteNote(volcano, locale),
          vei: volcano.historicVei,
        })}
      />
      {/* 폭발 지수 슬라이더(4~8) */}
      <RangeField
        label={t('volcano.vei')}
        min={4}
        max={8}
        step={1}
        value={vei}
        onChange={setVei}
        valueText={`VEI ${vei}`}
        // t(`volcano.vei${vei}`): 지수마다 다른 설명 글의 키를 조립. vei가 number라 타입이 넓으므로 `as 4 | 5 | 6 | 7 | 8`로 범위를 알려 줍니다
        description={`${t(`volcano.vei${vei as 4 | 5 | 6 | 7 | 8}`)}. ${t('volcano.veiHelp')}`}
      />
      {/* 미리 보기 상자: 화산재 반경과 그 안의 도시 */}
      <div className="rounded-xs border border-line p-3 text-sm leading-relaxed">
        <p>
          {t('volcano.ashRadius')}{' '}
          <strong className="display-num">
            {radius.toLocaleString(locale === 'ko' ? 'ko-KR' : 'en-US')}km
          </strong>
          {effective < vei
            ? ` ${t('volcano.reduced', { vei: effective })}`
            : ''}
        </p>
        <p className="text-muted">
          {nearby.length
            ? t('common.affectedCities', {
                list: nameList(
                  nearby.map((c) => c.id),
                  locale,
                ),
              })
            : t('volcano.noCities')}
        </p>
      </div>
      {/* 분화 버튼. 되돌리기 어려운 동작이라 danger 모양입니다. 결과 글을 상태에 넣어 아래 StatusMessage가 보여 주고 낭독기가 읽습니다 */}
      <Button
        variant="danger"
        onClick={() => {
          setResult(triggerEruption(volcano.id, vei))
          select(volcano.id)
        }}
      >
        {t('volcano.trigger', { name })}
      </Button>
      <StatusMessage
        message={pick(result.message)}
        tone={result.ok ? 'info' : 'error'}
      />
    </div>
  )
}
