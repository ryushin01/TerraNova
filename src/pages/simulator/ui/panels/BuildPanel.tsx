// 구조물 패널입니다: 지을 구조물(또는 정책)과 지을 곳을 골라, 예산이 되면 짓습니다.

import { useId, useState } from 'react'
import { ALL_SITES, getSite } from '../../model/site/data'
import {
  STRUCTURES,
  STRUCTURE_LIST,
  TARGET_LABEL,
  TARGET_LABEL_EN,
  structureName,
  structureSummary,
} from '../../model/structure/catalog'
import type {
  StructureKind,
  StructureTarget,
} from '../../model/structure/catalog'
import {
  EMPTY_TEXT,
  nameList,
  regionName,
  siteName,
  siteNote,
} from '../../model/text'
import { useWorldSampled } from '../../model/world/sampled'
import { useT } from '../i18n'
import { decimalYearToDate, formatBillions } from '@/shared/lib'
import { Button, ChoiceGroup, SelectField, StatusMessage } from '@/shared/ui'

/** 구조물 패널 */
export function BuildPanel() {
  const { t, pick, locale } = useT()
  const budget = useWorldSampled((s) => s.budget)
  const year = useWorldSampled((s) => s.year)
  const structures = useWorldSampled((s) => s.structures)
  const selectedSiteId = useWorldSampled((s) => s.selectedSiteId)
  const build = useWorldSampled((s) => s.build)
  // 미션 진행 중인지(미션 중에는 "바로 완공"을 쓸 수 없음). 선택자 안에서 비교까지 해서 참·거짓만 구독합니다
  const inMission = useWorldSampled((s) => s.mission?.status === 'active')
  const select = useWorldSampled((s) => s.select)

  // 고른 구조물 종류와, 종류마다 마지막으로 고른 지점. 종류를 바꿨다 돌아와도 그 종류에서 골랐던 곳이 남아 있습니다.
  // Partial<Record<…>>: 아직 고르지 않은 종류는 값이 없습니다
  const [kind, setKind] = useState<StructureKind>('sea-wall')
  const [siteByKind, setSiteByKind] = useState<
    Partial<Record<StructureKind, string>>
  >({})
  const [instant, setInstant] = useState(false)
  const [result, setResult] = useState({ message: EMPTY_TEXT, ok: true })
  // "바로 완공" 체크 상자와 그 이름표를 잇는 id
  const instantId = useId()

  // 고른 종류의 명세와, 그것을 지을 수 있는 지점들
  const spec = STRUCTURES[kind]
  const targetLabel = (target: StructureTarget) =>
    locale === 'en' ? TARGET_LABEL_EN[target] : TARGET_LABEL[target]
  const candidates = ALL_SITES.filter((site) => site.kind === spec.target)
  const selected = candidates.find((c) => c.id === selectedSiteId)
  // 지을 곳을 정하는 순서: 궤도·전 지구 구조물은 지점이 따로 없음 → 지구에서 고른 지점이 후보에 있으면 그곳 → 이 종류에서 전에 고른 곳 → 첫 후보
  const siteId =
    spec.target === 'orbit' || spec.target === 'global'
      ? spec.target
      : (selected?.id ?? siteByKind[kind] ?? candidates.at(0)?.id ?? '')
  // 예산이 되는지(안 되면 버튼을 못 누르게 하고 까닭을 보여 줌)
  const affordable = budget >= spec.cost

  // 고른 지점의 설명 글. 지점 종류마다 보여 줄 정보가 다릅니다(해협은 지켜지는 도시, 빙하는 해수면 상승 잠재량 등).
  // site.kind를 확인하면 그 뒤로 그 종류의 필드(protects, potentialRise …)를 쓸 수 있습니다(타입 좁히기)
  const describe = () => {
    const site = getSite(siteId)
    if (!site) return undefined
    const note = siteNote(site, locale)
    if (site.kind === 'strait')
      return t('build.strait', { note, list: nameList(site.protects, locale) })
    if (site.kind === 'glacier')
      return t('build.glacier', { note, m: site.potentialRise })
    if (site.kind === 'region')
      return t('build.region', { note, pop: site.population })
    if (site.kind === 'city')
      return t('build.city', { m: site.elevation, pop: site.population })
    return note
  }

  return (
    <div className="grid gap-5">
      <p className="flex items-baseline justify-between">
        <span className="label-caps">{t('build.budget')}</span>
        <span className="display-num text-xl">{formatBillions(budget)}</span>
      </p>
      <ChoiceGroup<StructureKind>
        legend={t('build.structures')}
        value={kind}
        onChange={setKind}
        columns={2}
        choices={STRUCTURE_LIST.map((s) => ({
          value: s.kind,
          label: structureName(s.kind, locale),
          hint: t('build.hint', {
            cost: formatBillions(s.cost),
            years: s.buildYears,
            target: targetLabel(s.target),
          }),
        }))}
      />
      <p className="text-sm leading-relaxed text-muted">
        {structureSummary(kind, locale)}
      </p>
      {spec.target === 'orbit' || spec.target === 'global' ? null : (
        <SelectField
          label={t('build.where', { target: targetLabel(spec.target) })}
          value={siteId}
          onChange={(id) => {
            setSiteByKind((m) => ({ ...m, [kind]: id }))
            select(id)
          }}
          options={candidates.map((c) => ({
            value: c.id,
            label: siteName(c, locale),
            group: regionName(c.region, locale),
          }))}
          description={describe()}
        />
      )}
      {inMission ? (
        <p className="text-sm text-muted">{t('build.missionRule')}</p>
      ) : (
        <div className="flex min-h-11 items-center gap-3">
          <input
            id={instantId}
            type="checkbox"
            checked={instant}
            onChange={(e) => setInstant(e.target.checked)}
            className="size-5 accent-accent"
          />
          <label htmlFor={instantId} className="text-sm">
            {t('build.instant')}
          </label>
        </div>
      )}
      <Button
        variant="primary"
        disabled={!affordable}
        aria-describedby={affordable ? undefined : `${instantId}-budget`}
        onClick={() =>
          setResult(build(kind, siteId, { instant: instant && !inMission }))
        }
      >
        {t('build.action', {
          name: structureName(kind, locale),
          cost: formatBillions(spec.cost),
        })}
      </Button>
      {affordable ? null : (
        <p id={`${instantId}-budget`} className="text-sm text-warn">
          {t('build.short', { amount: formatBillions(spec.cost - budget) })}
        </p>
      )}
      <StatusMessage
        message={pick(result.message)}
        tone={result.ok ? 'info' : 'error'}
      />

      <section aria-labelledby="built-list" className="grid gap-2">
        <h3 id="built-list" className="label-caps">
          {t('build.built', { count: structures.length })}
        </h3>
        {structures.length === 0 ? (
          <p className="text-sm text-muted">{t('build.none')}</p>
        ) : (
          <ul className="grid gap-1">
            {structures.map((s) => {
              const active = year >= s.completeYear
              return (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-2 border-t border-line py-2 text-sm"
                >
                  <span>
                    {structureName(s.kind, locale)}
                    <span className="text-muted">
                      {' '}
                      ·{' '}
                      {s.siteId === 'orbit' || s.siteId === 'global'
                        ? targetLabel(s.siteId)
                        : siteName(s.siteId, locale)}
                    </span>
                  </span>
                  <span className={active ? 'text-accent' : 'text-warn'}>
                    {active
                      ? t('build.active')
                      : t('build.pending', {
                          year: decimalYearToDate(
                            s.completeYear,
                          ).getUTCFullYear(),
                        })}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
