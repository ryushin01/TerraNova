// 보이저의 길: 케이프커내버럴의 실제 예보를 읽어 발사할 때를 정하고, 쏘아 올리며 우주 지도로 넘깁니다.

import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { pointQuery } from '../../api/queries'
import { PAD, canLaunch, launchAt, launchTimes } from '../../model/mission'
import type { Launch, Voyager } from '../../model/mission'
import { set, useWeather } from '../../model/store'
import { withUnit } from '../../model/units'
import { useT } from '../i18n'
import { useClock } from '../panel/clock'
import { Frame, Lines, Spot, When, nearest } from './Frame'
import type { MissionProps } from './MissionPanel'
import { LAUNCH, RULES, WORDS } from './words'
import css from './mission.module.css'

/** 불을 뿜고 화면을 벗어나기까지(ms). mission.module.css의 rise와 같은 길이 */
const RISE = 3600

export function VoyagerPanel({
  hidden,
  source,
  onShow,
  onFall,
  onClose,
  onLeave,
}: MissionProps<Voyager>) {
  const { pick } = useT()
  const time = useWeather((s) => s.time)
  const units = useWeather((s) => s.settings.units)
  // 발사장의 시각으로 읽음
  const clock = useClock('America/New_York')
  const [times] = useState(() => launchTimes(source.meta, Date.now()))
  const [rising, setRising] = useState(false)
  const at = nearest(times, time)
  useEffect(() => {
    set({
      time: times[0],
      playing: false,
      place: { ...PAD, name: LAUNCH.pad },
      layer: 'cloud',
    })
    onShow(PAD)
    // 창이 열릴 때 한 번만 발사장으로
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [times])
  const { data: point, isError } = useQuery(pointQuery(source, PAD))
  const rules = point && launchAt(point, at)
  const go = rules && canLaunch(rules)

  const read = ({ id, value }: Launch) =>
    id === 'window'
      ? clock.time(at)
      : id === 'gust'
        ? withUnit(value, 'speed', units)
        : id === 'rain'
          ? withUnit(value, 'rain', units)
          : id === 'storm'
            ? `${Math.round(value)} J/kg`
            : `${Math.round(value)}%`

  const launch = () => {
    if (!rules || rising) return
    setRising(true)
    onFall(true)
    const quick = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const points = rules.reduce((sum, rule) => sum + rule.points, 0)
    setTimeout(
      () => {
        onLeave(`&mission=voyager&run=launch.${Math.round(points)}`)
        // 우주 지도가 열리지 않아 지구에 머물면 다시 쏠 수 있게 되돌림(묻는 데 4초까지)
        setTimeout(() => {
          setRising(false)
          onFall(false)
        }, 5000)
      },
      quick ? 300 : RISE,
    )
  }

  return (
    <Frame
      name={pick(LAUNCH.name)}
      hidden={hidden}
      onClose={onClose}
      action={
        <button
          type="button"
          className={css.go}
          disabled={!go || rising}
          onClick={launch}
        >
          {pick(rising ? LAUNCH.rising : go ? LAUNCH.go : LAUNCH.hold)}
        </button>
      }
    >
      <p>{pick(LAUNCH.brief)}</p>
      <When label={pick(LAUNCH.when)} times={times} at={at} clock={clock} />
      <Spot read={Boolean(rules)}>
        {isError ? (
          <p>{pick(WORDS.failed)}</p>
        ) : !rules ? (
          <p>{pick(WORDS.reading)}</p>
        ) : (
          <Lines
            lines={rules.map((rule) => ({
              id: rule.id,
              name: RULES[rule.id],
              value: read(rule),
              grade: rule.grade,
              says:
                rule.id === 'window'
                  ? rule.grade === 'good'
                    ? LAUNCH.open
                    : LAUNCH.shut
                  : undefined,
            }))}
          />
        )}
      </Spot>
      <p className={css.limits}>{pick(LAUNCH.note)}</p>
    </Frame>
  )
}
