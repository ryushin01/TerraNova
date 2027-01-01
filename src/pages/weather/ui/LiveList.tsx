// '지금' 탭: 태풍·위성 구름·오로라·산불·지진·위성을 켜고 끄고, 내 파일의 점과 선을 올립니다.

import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Source } from '../api/load'
import { quakesQuery } from '../api/queries'
import { LIVE } from '../model/layers'
import type { Live } from '../model/layers'
import { MOST_BYTES, readOwn } from '../model/own'
import { set, useWeather } from '../model/store'
import type { Text } from '../model/text'
import { Toggle } from './TopBar'
import { useT } from './i18n'
import { Icon } from './icons'
import css from './weather.module.css'

export const LIVE_NAMES: Record<
  Live,
  { name: Text; note: Text; colour: string }
> = {
  cyclones: {
    colour: '#f2603c',
    name: { ko: '태풍·허리케인', en: 'Cyclones' },
    note: {
      ko: '지금 도는 열대 저기압과 JTWC·NHC가 예보한 길. 지나온 길은 실선, 예보는 점선입니다.',
      en: 'Tropical cyclones with official JTWC and NHC forecast tracks: solid behind, dashed ahead.',
    },
  },
  clouds: {
    colour: '#ffffff',
    name: { ko: '위성 구름', en: 'Satellite clouds' },
    note: {
      ko: '위성이 밤낮으로 본 구름의 지난 24시간. 안개와 낮은 구름은 흐릿하고 극지방은 보지 못합니다. NOAA가 GOES·Meteosat·히마와리를 모은 것.',
      en: 'The last 24 hours of cloud as satellites saw it, day and night. Fog and low cloud can be faint, and the poles aren’t seen. From NOAA, using GOES, Meteosat and Himawari.',
    },
  },
  aurora: {
    colour: '#3cf08a',
    name: { ko: '오로라', en: 'Aurora' },
    note: {
      ko: 'NOAA의 오로라 확률. 극지방 가까운 밤 쪽을 보세요.',
      en: 'NOAA’s short-range forecast. Look on the night side, near the poles.',
    },
  },
  fires: {
    colour: '#ff9a3c',
    name: { ko: '산불', en: 'Fires' },
    note: {
      ko: 'NASA 위성이 24시간 동안 본 뜨거운 곳. 가스 불꽃과 화산도 섞입니다.',
      en: 'Heat seen by NASA satellites in 24 h. Includes some gas flares and volcanoes.',
    },
  },
  quakes: {
    colour: '#b78cff',
    name: { ko: '지진', en: 'Earthquakes' },
    note: {
      ko: '지난 7일의 규모 2.5 넘는 지진(USGS)과 경계가 올라간 미국 화산.',
      en: 'Magnitude 2.5+ over 7 days (USGS), plus US volcanoes on alert.',
    },
  },
  satellites: {
    colour: '#ffdc8a',
    name: { ko: '위성', en: 'Satellites' },
    note: {
      ko: '우주 정거장과 가장 밝은 위성, 스타링크 전부를 실제 높이에. 누르면 무엇인지 알려 줍니다.',
      en: 'The ISS, Tiangong, the brightest satellites and every Starlink, at true height. Tap one to see what it is.',
    },
  },
}

export function LiveList({ source }: { source?: Source }) {
  const { t, pick } = useT()
  const live = useWeather((s) => s.live)
  const [now] = useState(() => Date.now() / 1000)
  const quakes = useQuery({
    ...quakesQuery(source ?? NONE),
    enabled: Boolean(source),
  })
  const strong = quakes.data?.filter(
    ([, , size, , seconds]) => size >= 5 && now - seconds < 86_400,
  ).length
  return (
    <>
      {LIVE.map((id) => (
        <Toggle
          key={id}
          colour={LIVE_NAMES[id].colour}
          label={pick(LIVE_NAMES[id].name)}
          tag={
            id === 'quakes' && strong !== undefined
              ? t('live.strong', { n: strong })
              : undefined
          }
          note={pick(LIVE_NAMES[id].note)}
          checked={live.includes(id)}
          onChange={(on) =>
            set({
              live: on ? [...live, id] : live.filter((item) => item !== id),
            })
          }
        />
      ))}
      <OwnLayers />
      <p className={css.stamp}>{t('live.stamp')}</p>
    </>
  )
}
/** 자료를 아직 못 정했을 때 질의 모양만 맞추는 빈 것(받지 않음) */
export const NONE: Source = {
  base: '',
  sample: true,
  meta: { run: '', steps: [0, 1], layers: {}, points: [], credit: '' },
}

function OwnLayers() {
  const { t } = useT()
  const own = useWeather((s) => s.own)
  const [wrong, setWrong] = useState(false)
  const id = useId()
  const add = async (file: File | undefined) => {
    if (!file) return
    const layer =
      file.size > MOST_BYTES ? undefined : readOwn(file.name, await file.text())
    setWrong(!layer)
    if (layer) set({ own: [...useWeather.getState().own, layer] })
  }
  return (
    <section className={css.own}>
      <h3>{t('own.title')}</h3>
      <p>{t('own.note')}</p>
      <label htmlFor={id}>{t('own.add')}</label>
      <input
        id={id}
        type="file"
        accept=".geojson,.json,.kml,.gpx,.csv,.txt"
        aria-describedby={wrong ? `${id}-wrong` : undefined}
        aria-invalid={wrong}
        onChange={(event) => {
          void add(event.currentTarget.files?.[0])
          // 같은 파일을 다시 골라도 알아차리게
          event.currentTarget.value = ''
        }}
      />
      {wrong && (
        <p id={`${id}-wrong`} role="alert" className={css.wrong}>
          {t('own.wrong')}
        </p>
      )}
      <ul className={css.chosen}>
        {own.map((layer) => (
          <li key={layer.id}>
            <button
              type="button"
              aria-label={t('layers.remove', { name: layer.name })}
              onClick={() =>
                set({ own: own.filter((item) => item.id !== layer.id) })
              }
            >
              <i style={{ background: '#ffe08a' }} />
              {layer.name}
              <Icon name="close" size={13} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
