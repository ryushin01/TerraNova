// 지구본에서 누른 비행기·특보·웹캠의 카드.

import { useQuery } from '@tanstack/react-query'
import { distanceKm } from '@/shared/lib'
import type { Source } from '../api/load'
import { camQuery, routeQuery } from '../api/now'
import { pointQuery } from '../api/queries'
import { conditionAt, sampleAt } from '../model/forecast'
import { LEVELS, PLANE_KINDS, airAt, planeAt } from '../model/now'
import type { Alert, Cam, Plane } from '../model/now'
import { useWeather } from '../model/store'
import type { LiveItem } from './useLive'
import { compass, degrees, withUnit } from '../model/units'
import { useT } from './i18n'
import { useClock } from './panel/clock'
import css from './weather.module.css'

/** 비행기 하나: 길, 높이와 속도, 바깥 온도, 내릴 곳의 날씨 */
function PlaneCard({
  plane,
  source,
  opened,
}: {
  plane: Plane
  source: Source
  /** 누른 시각. 카드의 수가 계속 흔들리지 않게 그때의 자리로 셈 */
  opened: number
}) {
  const { t, pick, locale } = useT()
  const clock = useClock()
  const units = useWeather((s) => s.settings.units)
  const here = planeAt(plane, opened)
  const below = useQuery(pointQuery(source, here))
  const route = useQuery({
    ...routeQuery(plane.call),
    enabled: Boolean(plane.call),
  })
  const to = route.data?.to
  const landing = useQuery({
    ...pointQuery(source, to ?? here),
    enabled: Boolean(to),
  })
  const left = to && distanceKm(here, to)
  // 지금 속도로 곧게 날아간다고 본 어림
  const arrive =
    left !== undefined && plane.speed > 30
      ? opened + (left / plane.speed) * 1e6
      : undefined
  const ground = below.data && sampleAt(below.data, opened).t
  const facts: [string, string][] = [
    [t('plane.height'), withUnit(plane.height, 'height', units)],
    [t('plane.speed'), withUnit(plane.speed, 'speed', units)],
    [t('plane.heading'), compass(plane.track, locale)],
    ...(ground === undefined
      ? []
      : [
          [
            t('plane.outside'),
            t('plane.about', {
              n: degrees(airAt(plane.height, ground), units),
            }),
          ] satisfies [string, string],
        ]),
    ...(left === undefined
      ? []
      : [
          [t('plane.left'), withUnit(left, 'distance', units)] satisfies [
            string,
            string,
          ],
        ]),
    ...(arrive === undefined
      ? []
      : [[t('plane.arrive'), clock.time(arrive)] satisfies [string, string]]),
  ]
  const weather =
    to && arrive !== undefined && landing.data
      ? {
          name: pick(conditionAt(landing.data, arrive).name),
          temp: degrees(sampleAt(landing.data, arrive).t, units),
        }
      : undefined
  return (
    <div className={css.card}>
      <h2>{plane.call || plane.reg || t('plane.unknown')}</h2>
      <p>
        {[
          route.data?.airline,
          pick(PLANE_KINDS[plane.kind].name),
          plane.type,
          plane.reg,
          plane.army && t('plane.army'),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {route.data ? (
        <p className={css.route}>
          <b>{route.data.from.code}</b> {route.data.from.city}
          <span aria-hidden="true">→</span>
          <span className="sr-only">{t('plane.to')}</span>
          <b>{route.data.to.code}</b> {route.data.to.city}
        </p>
      ) : (
        !route.isLoading && <p>{t('plane.noRoute')}</p>
      )}
      <dl>
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {weather && to && (
        <p>
          {t('plane.landing', {
            c: to.city || to.code,
            w: weather.name,
            t: weather.temp,
          })}
        </p>
      )}
    </div>
  )
}

function AlertCard({
  alerts,
  onForecast,
}: {
  alerts: readonly Alert[]
  /** 특보를 읽은 뒤 그 자리의 예보로 */
  onForecast: () => void
}) {
  const { t, pick, locale } = useT()
  const clock = useClock()
  const country = (code: string) => {
    try {
      return new Intl.DisplayNames(locale, { type: 'region' }).of(
        code === 'UK' ? 'GB' : code,
      )
    } catch {
      return code
    }
  }
  return (
    <div className={css.card}>
      <h2>{t('alert.title', { n: alerts.length })}</h2>
      <ul>
        {alerts.slice(0, 6).map((alert, i) => {
          const level = LEVELS[alert.level - 1]
          return (
            <li key={i}>
              <h3>
                <i style={{ background: level.colour }} aria-hidden="true" />
                {t('alert.name', {
                  h: pick(alert.hazard),
                  l: pick(level.name),
                })}
              </h3>
              <p>
                {[alert.event, alert.place].filter(Boolean).join(' · ')}
                <br />
                {alert.until
                  ? t('alert.when', {
                      a: clock.full(alert.from),
                      b: clock.full(alert.until),
                    })
                  : t('alert.since', { a: clock.full(alert.from) })}{' '}
                · {country(alert.country)}
              </p>
              {alert.note && (
                <details>
                  <summary>{t('alert.read')}</summary>
                  <p dir="auto">{alert.note}</p>
                </details>
              )}
            </li>
          )
        })}
      </ul>
      <button type="button" className={css.more} onClick={onForecast}>
        {t('alert.forecast')}
      </button>
    </div>
  )
}

function CamCard({ cam }: { cam: Cam }) {
  const { t } = useT()
  const clock = useClock()
  const view = useQuery(camQuery(cam.id))
  return (
    <div className={css.card}>
      <h2>{cam.title}</h2>
      {view.data?.image ? (
        <>
          <img
            src={view.data.image}
            width={400}
            height={224}
            alt={t('cam.alt', { name: cam.title })}
            referrerPolicy="no-referrer"
          />
          <p>
            {view.data.taken !== undefined &&
              `${t('cam.taken', { d: clock.full(view.data.taken) })} · `}
            <a
              href={view.data.link ?? 'https://www.windy.com/webcams'}
              target="_blank"
              rel="noreferrer"
            >
              {t('cam.credit')}
            </a>
          </p>
        </>
      ) : (
        <p role="status">{t(view.isLoading ? 'cam.loading' : 'cam.failed')}</p>
      )}
    </div>
  )
}

/** 누른 것에 맞는 카드 */
export function NowCard({
  item,
  source,
  opened,
  onForecast,
}: {
  item: LiveItem
  source: Source
  opened: number
  onForecast: () => void
}) {
  if (item.plane)
    return <PlaneCard plane={item.plane} source={source} opened={opened} />
  if (item.cam) return <CamCard cam={item.cam} />
  return <AlertCard alerts={item.alerts ?? []} onForecast={onForecast} />
}
