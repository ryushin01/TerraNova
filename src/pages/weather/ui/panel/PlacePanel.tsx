// 누르거나 찾은 자리의 날씨 창: 머리, 지금 날씨, 관측, 네 가지 탭.

import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Source } from '../../api/load'
import { spotModelsQuery } from '../../api/now'
import { modelsQuery, pointQuery, stationsQuery } from '../../api/queries'
import {
  conditionAt,
  daily,
  dayKey,
  feelsLike,
  sampleAt,
} from '../../model/forecast'
import { comparisonAt, nearestStation } from '../../model/live'
import type { Place } from '../../model/store'
import { set, usePanelTime, useWeather } from '../../model/store'
import { compass, coordinates, degrees, withUnit } from '../../model/units'
import { useT } from '../i18n'
import { useSheet } from '../useSheet'
import { Icon } from '../icons'
import { AirTab } from './AirTab'
import { ForecastTab } from './ForecastTab'
import { ModelsTab } from './ModelsTab'
import { SeaTab } from './SeaTab'
import { TideNote } from './Tides'
import { useTide } from './useTide'
import { Speak } from './Speak'
import { useClock } from './clock'
import css from './panel.module.css'

const TABS = ['forecast', 'sea', 'models', 'air'] as const
type TabId = (typeof TABS)[number]

export function PlacePanel({
  source,
  place,
  countryName,
  saved,
  onSave,
}: {
  source: Source
  place: Place
  countryName: (code: string) => string
  saved: boolean
  onSave: () => void
}) {
  const { t, pick, locale } = useT()
  const units = useWeather((s) => s.settings.units)
  const time = usePanelTime()
  const [tab, setTab] = useState<TabId>('forecast')
  const tabs = useRef<HTMLDivElement>(null)
  const {
    data: point,
    isError,
    isPending,
  } = useQuery(pointQuery(source, place))
  const { data: stations } = useQuery(stationsQuery(source))
  const stored = useQuery(modelsQuery(source))
  const clock = useClock(place.zone)
  const near = stations && nearestStation(stations, place)
  const nearby = stored.data ? comparisonAt(stored.data, place) : undefined
  // 받아 둔 도시에서 멀면 그 자리를 바로 물어봄
  const spot = useQuery({
    ...spotModelsQuery(place),
    enabled: !stored.isLoading && (nearby?.away ?? 999) > 25,
  })
  const comparison = (spot.data && comparisonAt(spot.data, place)) ?? nearby
  // 바다 자료가 있는 자리에서만 바다 탭을 보임
  const sea = Boolean(point?.series.wave?.value.some(Number.isFinite))
  const shownTabs = TABS.filter((id) => id !== 'sea' || sea)
  const tide = useTide(place, Boolean(point?.sea))
  const sheet = useSheet(() => set({ place: undefined }), 47)
  const current = shownTabs.includes(tab) ? tab : 'forecast'

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') set({ place: undefined })
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [])

  const named = place.name && (place.away ?? 0) < 12
  const title =
    place.name && (place.away ?? 0) < 60 ? pick(place.name) : coordinates(place)
  const where = [
    place.name &&
      !named &&
      t('place.near', {
        name: pick(place.name),
        n: Math.round(place.away ?? 0),
      }),
    place.country && countryName(place.country),
    place.zone,
  ]
    .filter(Boolean)
    .join(' · ')
  const now = point && sampleAt(point, time)
  const days = point ? daily(point, time, place.zone) : []
  const today =
    days.find((day) => day.key === dayKey(time, place.zone)) ?? days[0]
  const feels = now && feelsLike(now.t, now.dew, now.wind)
  return (
    <aside
      className={css.panel}
      style={sheet.style}
      data-pulling={sheet.pulling}
      aria-label={title}
      data-ui
    >
      <button
        type="button"
        className={css.grip}
        aria-label={t(sheet.tall ? 'sheet.small' : 'sheet.tall')}
        {...sheet.grip}
      />
      <header>
        <div>
          <h2>{title}</h2>
          <p>{where}</p>
        </div>
        <button
          type="button"
          aria-pressed={saved}
          aria-label={t(saved ? 'place.saved' : 'place.save')}
          onClick={onSave}
        >
          <Icon name="star" fill={saved} />
        </button>
        <button
          type="button"
          aria-label={t('place.close')}
          onClick={() => set({ place: undefined })}
        >
          <Icon name="close" />
        </button>
      </header>
      <div className={css.body} tabIndex={0} role="group" aria-label={title}>
        {isPending && <p role="status">{t('place.loading')}</p>}
        {isError && <p role="alert">{t('place.failed')}</p>}
        {point && now && feels && (
          <>
            <Speak
              place={title}
              now={now}
              feels={feels.value}
              sky={conditionAt(point, time).name}
              days={days}
              point={point}
            />
            <section className={css.now}>
              <strong>{degrees(now.t, units)}</strong>
              <div>
                <p>
                  {pick(conditionAt(point, time).name)}
                  <small>
                    {t('place.feels', { t: degrees(feels.value, units) })}{' '}
                    <span>({t(`feels.by.${feels.by}`)})</span>
                  </small>
                </p>
                <p className={css.limits}>
                  <span>
                    {t('place.high', { t: degrees(today.high, units) })}
                  </span>
                  <span>
                    {t('place.low', { t: degrees(today.low, units) })}
                  </span>
                </p>
              </div>
              <small>{t('place.valid', { d: clock.full(time) })}</small>
            </section>
            {near && (
              <p className={css.observed}>
                <b>{t('place.observed')}</b>
                <span>{degrees(near.station.t, units)}</span>
                {near.station.wind !== null && (
                  <span>
                    {withUnit(near.station.wind, 'speed', units)}{' '}
                    {near.station.from !== null &&
                      compass(near.station.from, locale)}
                  </span>
                )}
                {near.station.pressure !== null && (
                  <span>{near.station.pressure} hPa</span>
                )}
                <small>
                  {near.station.id} · {near.away.toFixed(1)}km ·{' '}
                  {clock.full(near.station.time)}
                </small>
              </p>
            )}
            <div
              ref={tabs}
              role="tablist"
              aria-label={t('place.tabs')}
              className={css.tabs}
            >
              {shownTabs.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`place-tab-${id}`}
                  aria-controls="place-tabpanel"
                  aria-selected={id === current}
                  tabIndex={id === current ? 0 : -1}
                  onClick={() => {
                    setTab(id)
                    // 낮은 창(휴대폰)에서는 고른 탭의 내용이 바로 보이게 탭 줄을 위로 붙임
                    const row = tabs.current
                    const body = row?.parentElement
                    if (body && window.innerWidth <= 900)
                      body.scrollTop = row.offsetTop - body.offsetTop
                  }}
                  onKeyDown={(event) => {
                    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
                    if (!step) return
                    const at =
                      (shownTabs.indexOf(current) + step + shownTabs.length) %
                      shownTabs.length
                    setTab(shownTabs[at])
                    tabs.current?.querySelectorAll('button')[at].focus()
                  }}
                >
                  {t(`tab.${id}`)}
                </button>
              ))}
            </div>
            <div
              id="place-tabpanel"
              role="tabpanel"
              aria-labelledby={`place-tab-${current}`}
              className={css.cards}
            >
              {current === 'forecast' && (
                <ForecastTab
                  source={source}
                  point={point}
                  place={place}
                  days={days}
                  station={near}
                  comparison={comparison}
                />
              )}
              {current === 'sea' && (
                <SeaTab
                  source={source}
                  point={point}
                  place={place}
                  tide={tide}
                />
              )}
              {current === 'models' && (
                <ModelsTab comparison={comparison} zone={place.zone} />
              )}
              {current === 'air' && <AirTab point={point} />}
            </div>
            {tide && current !== 'sea' && (
              <TideNote
                tide={tide}
                zone={place.zone}
                onOpen={() => setTab('sea')}
              />
            )}
            <footer>
              <p>
                {source.meta.credit}. {t('credit.run', { d: source.meta.run })}
              </p>
              <p>{t('credit.models')}</p>
              <p>{t('credit.observed')}</p>
            </footer>
          </>
        )}
      </div>
    </aside>
  )
}
