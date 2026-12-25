// '오늘의 지구' 패널입니다: 실제 세계의 최근 지진(USGS)과 지자기 활동(NOAA Kp)을 보여 줍니다.
// 자료는 배포할 때 받아 사이트에 넣은 것이라, 방문자의 브라우저는 외부 API를 부르지 않습니다(오프라인에서도 마지막 자료가 보임).

import { useEffect, useId, useRef, useState } from 'react'
import { fetchToday, loadTodaySnapshot } from '../../api/loadToday'
import { useToday } from '../../model/today/store'
import { kpLevel, summarizeToday } from '../../model/today/today'
import { useT } from '../i18n'
import { formatKp, formatUtc } from '../todayFormat'
import { Button } from '@/shared/ui'

/** 목록에 보여 줄 지진 수(규모가 큰 순) */
const SHOWN = 10

/** 자료의 출처 링크(기관 이름과 주소). 출처를 밝히는 것은 자료를 쓰는 조건이기도 합니다 */
const SOURCES = [
  { name: 'USGS', href: 'https://earthquake.usgs.gov/earthquakes/map/' },
  {
    name: 'NOAA SWPC',
    href: 'https://www.swpc.noaa.gov/products/planetary-k-index',
  },
] as const

/** 자료를 불러옵니다(사이트 안의 파일 → 실패하면 내장 스냅숏) */
const load = () =>
  useToday.getState().ensureLoaded(fetchToday, loadTodaySnapshot)

/**
 * 이 패널이 화면에 보일 때 자료를 불러오는 훅.
 * 가려진 탭은 <Activity>가 이펙트를 쉬게 하므로, 이 이펙트는 탭이 보일 때에야 실행됩니다.
 * 그 위에 IntersectionObserver(요소가 화면에 들어왔는지 알려 주는 브라우저 기능)를 써서, 모바일처럼 패널이 화면 아래에 있을 때는 스크롤해 들어올 때 불러옵니다.
 * IntersectionObserver가 없는 환경에서는 바로 불러옵니다
 */
function useLoadWhenVisible() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof IntersectionObserver === 'undefined') {
      void load()
      return
    }
    const observer = new IntersectionObserver((entries) => {
      // 화면에 들어왔으면 한 번만 불러오고 지켜보기를 끝냄
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect()
        void load()
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return ref
}

/** 오늘의 지구 패널 */
export function TodayPanel() {
  const { t, locale } = useT()
  const id = useId()
  const ref = useLoadWhenVisible()
  const enabled = useToday((s) => s.enabled)
  const status = useToday((s) => s.status)
  const data = useToday((s) => s.data)
  const fromSnapshot = useToday((s) => s.fromSnapshot)
  const setEnabled = useToday((s) => s.setEnabled)
  const focus = useToday((s) => s.focus)
  // 화면을 연 시각. 그리는 중에 Date.now()를 부르지 않도록 처음 한 번만 읽음
  const [now] = useState(() => Date.now())
  // 받은 자료를 요약(자료가 아직 없으면 null)
  const summary = data ? summarizeToday(data, now) : null
  // 내장 스냅숏을 보여 줄 때는 이미 따로 알리므로, 사이트 자료가 낡은 경우만 알림
  const staleSince = !fromSnapshot && summary?.stale ? summary.fetchedAt : null
  const kp = summary?.kpNow?.kp ?? 0
  const largest = data
    ? [...data.quakes].sort((a, b) => b.mag - a.mag).slice(0, SHOWN)
    : []

  return (
    <div ref={ref} className="grid gap-5">
      <section aria-labelledby={`${id}-heading`} className="grid gap-2">
        <h2
          id={`${id}-heading`}
          className="font-display text-lg font-semibold text-ice"
        >
          {t('today.heading')}
        </h2>
        <p className="text-sm text-muted">{t('today.intro')}</p>
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm text-ice">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
            className="size-5 accent-accent"
          />
          {t('today.show')}
        </label>
      </section>

      {status === 'error' ? (
        <div className="grid gap-2">
          <p role="alert" className="text-sm text-danger">
            {t('today.error')}
          </p>
          <Button onClick={() => void load()}>{t('today.retry')}</Button>
        </div>
      ) : null}
      {!data && status !== 'error' ? (
        <p role="status" className="text-sm text-muted">
          {t('today.loading')}
        </p>
      ) : null}

      {/* 스냅숏으로 대신 보여 주거나, 사이트 자료가 오래 갱신되지 않았을 때 */}
      {/* 안내가 읽히도록 상태 영역은 늘 두고 내용만 바꿈 */}
      <p role="status" className="text-sm text-warn empty:hidden">
        {fromSnapshot ? t('today.snapshot') : ''}
        {staleSince
          ? t('today.stale', {
              time: formatUtc(Date.parse(staleSince), locale),
            })
          : ''}
      </p>
      {fromSnapshot ? (
        <Button onClick={() => void load()}>{t('today.retry')}</Button>
      ) : null}

      {data && summary ? (
        <>
          <p className="text-sm text-ice">
            {t('today.asOf', {
              time: formatUtc(Date.parse(data.fetchedAt), locale),
            })}
          </p>

          <section aria-labelledby={`${id}-kp`} className="grid gap-1">
            <h3 id={`${id}-kp`} className="label-caps">
              {t('today.kpHeading')}
            </h3>
            <p className="font-semibold text-ice">
              {t('today.kpNow', {
                kp: formatKp(kp),
                level: t(`today.level.${kpLevel(kp)}`),
              })}
            </p>
            <p className="text-sm text-muted">
              {t('today.kpMax', { kp: formatKp(summary.kpMax24h) })}
            </p>
            <p className="text-xs text-muted">{t('today.auroraHint')}</p>
          </section>

          <section aria-labelledby={`${id}-quakes`} className="grid gap-2">
            <h3 id={`${id}-quakes`} className="label-caps">
              {t('today.quakesHeading')}
            </h3>
            <p className="text-sm text-muted">
              {t('today.quakeCount', {
                n: summary.quakeCount,
                shown: largest.length,
              })}
            </p>
            <ul className="grid gap-1">
              {largest.map((quake) => {
                const label = t('today.quake', {
                  mag: quake.mag.toFixed(1),
                  place: quake.place,
                })
                return (
                  <li key={quake.id}>
                    {/* 보이는 글자를 그대로 이름으로 쓰고 할 일만 덧붙임 (WCAG 2.5.3 레이블 속 이름) */}
                    <button
                      type="button"
                      onClick={() => focus(quake.id)}
                      className="grid min-h-11 w-full gap-0.5 rounded-xs border border-line px-3 py-2 text-left text-sm text-ice hover:border-ice"
                    >
                      <span className="font-semibold">{label}</span>
                      <span className="text-xs text-muted">
                        {t('today.quakeMeta', {
                          time: formatUtc(quake.time, locale),
                          depth: quake.depthKm,
                        })}
                        {quake.tsunami ? ` · ${t('today.tsunami')}` : ''}
                      </span>
                      <span className="sr-only">{t('today.focus')}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>

          <p className="text-xs text-muted">
            {t('today.sources')}:{' '}
            {SOURCES.map((source, i) => (
              <span key={source.name}>
                {i > 0 ? ' · ' : ''}
                <a
                  href={source.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-ice underline underline-offset-2"
                >
                  {source.name}
                  <span className="sr-only"> ({t('today.newWindow')})</span>
                </a>
              </span>
            ))}
          </p>
        </>
      ) : null}
    </div>
  )
}
