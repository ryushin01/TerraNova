// 예보를 이 기기의 목소리로 읽어 줍니다(브라우저 음성 합성, 밖으로 나가는 요청 없음).

import { useEffect, useState } from 'react'
import type { PointForecast } from '../../model/data'
import { rainAhead } from '../../model/forecast'
import type { Day, Moment } from '../../model/forecast'
import { useWeather } from '../../model/store'
import type { Text } from '../../model/text'
import { compass, measure, reading, windFrom } from '../../model/units'
import { useT } from '../i18n'
import { Icon } from '../icons'
import css from './panel.module.css'

/** 오래된 브라우저와 일부 앱 안 브라우저에는 음성 합성이 없음 */
const canSpeak = (): boolean => 'speechSynthesis' in window

export function Speak({
  place,
  now,
  feels,
  sky,
  days,
  point,
}: {
  place: string
  now: Moment
  feels: number
  sky: Text
  days: readonly Day[]
  point: PointForecast
}) {
  const { t, pick, locale } = useT()
  const units = useWeather((s) => s.settings.units)
  const [speaking, setSpeaking] = useState(false)
  const [missing, setMissing] = useState(false)
  // 창을 닫거나 다른 자리로 가면 읽기를 멈춤
  useEffect(
    () => () => {
      if (canSpeak()) window.speechSynthesis.cancel()
    },
    [place],
  )

  const script = () => {
    const temp = (value: number) => reading(value, 'temp', units)
    const { day } = rainAhead(point, now.time)
    const next = days.at(1)
    return [
      t('say.now', {
        place,
        sky: pick(sky),
        t: temp(now.t),
        f: temp(feels),
      }),
      t('say.today', { h: temp(days[0].high), l: temp(days[0].low) }),
      t('say.wind', {
        d: compass(windFrom(now.u, now.v), locale),
        w: reading(now.wind, 'speed', units),
        u:
          units === 'metric'
            ? locale === 'ko'
              ? '킬로미터'
              : 'kilometres an hour'
            : measure('speed', units).label,
      }),
      day >= 0.5 ? t('say.wet', { n: Math.round(day) }) : t('say.dry'),
      next
        ? t('say.tomorrow', {
            sky: pick(next.condition.name),
            l: temp(next.low),
            h: temp(next.high),
          })
        : '',
    ].join(' ')
  }
  const toggle = () => {
    if (!canSpeak()) return setMissing(true)
    if (speaking) {
      window.speechSynthesis.cancel()
      setSpeaking(false)
      return
    }
    const voice = new SpeechSynthesisUtterance(script())
    voice.lang = locale === 'ko' ? 'ko-KR' : 'en-US'
    voice.onend = () => setSpeaking(false)
    voice.onerror = () => setSpeaking(false)
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(voice)
    setSpeaking(true)
  }
  return (
    <section className={css.speak} data-on={speaking}>
      <h3>{t('say.title')}</h3>
      <button type="button" onClick={toggle}>
        <i>
          <Icon name={speaking ? 'pause' : 'volume'} size={18} />
        </i>
        <span>
          {t(speaking ? 'say.stop' : 'say.play')}
          <small>{t(missing ? 'say.none' : 'say.note')}</small>
        </span>
        <span className={css.wave} aria-hidden="true">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} style={{ animationDelay: `${i * -0.13}s` }} />
          ))}
        </span>
      </button>
    </section>
  )
}
