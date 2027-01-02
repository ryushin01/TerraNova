// '지금' 탭: 특보·비행기·태풍·번개·비 레이더·위성 구름·오로라·산불·지진·위성·웹캠을 켜고 끄고, 내 파일의 점과 선을 올립니다.

import { Fragment, Suspense, lazy, useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Source } from '../api/load'
import { planesQuery } from '../api/now'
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

// 비행기를 켰을 때만 받음
const PlaneFilter = lazy(() =>
  import('./PlaneFilter').then((module) => ({ default: module.PlaneFilter })),
)

export const LIVE_NAMES: Record<
  Live,
  { name: Text; note: Text; colour: string; where?: Text }
> = {
  alerts: {
    colour: '#ff9a3c',
    name: { ko: '기상 특보', en: 'Weather warnings' },
    where: { ko: '50개 나라쯤', en: 'About 50 countries' },
    note: {
      ko: '지금이나 하루 안에 걸리는 공식 특보를 노랑·주황·빨강으로. 세계기상기구가 모은 나라마다의 기상청과 일본 기상청. 구역 안을 누르면 읽을 수 있습니다. 색이 없다고 안전한 것은 아니며, 빠진 나라도 있습니다.',
      en: 'Official warnings in force now or within a day, in yellow, orange and red, from national weather services gathered by the WMO, and Japan’s JMA. Tap inside an area to read the warning. No colour doesn’t mean no danger: some countries aren’t covered.',
    },
  },
  planes: {
    colour: '#a9b8ff',
    name: { ko: '비행기', en: 'Live planes' },
    note: {
      ko: '지금 하늘에 있는 수천 대. 누르면 어디에서 어디로 가는지, 바깥 온도와 내릴 곳의 날씨를 알려 줍니다. 15분쯤마다 새로 받고 그 사이는 날던 대로 움직입니다. OpenSky Network.',
      en: 'Thousands of planes in the air now. Tap one for its route, the temperature outside and the weather where it’s landing. Refreshed about every 15 minutes, and moved along its course in between. From the OpenSky Network.',
    },
  },
  lightning: {
    colour: '#ffe666',
    name: { ko: '번개', en: 'Lightning' },
    where: {
      ko: '아메리카·태평양·동아시아·유럽·아프리카',
      en: 'Americas, Pacific, East Asia, Europe, Africa',
    },
    note: {
      ko: '지난 15분쯤 번개가 친 곳. 밝고 클수록 잦습니다. NOAA의 땅 위 관측망과 EUMETSAT의 위성.',
      en: 'Where lightning struck in about the last 15 minutes; bigger and brighter means more often. From NOAA’s ground networks and EUMETSAT’s satellite.',
    },
  },
  radar: {
    colour: '#4fd0a0',
    name: { ko: '비 레이더', en: 'Rain radar' },
    where: { ko: '레이더가 있는 나라', en: 'Countries with radar' },
    note: {
      ko: '지금 비가 내리는 곳, 몇 분 전 모습. 켜면 지난 한 시간을 한 번 보여 줍니다. 연한 하늘색은 눈입니다. 바다 한가운데와 레이더가 없는 나라는 비어 있습니다. RainViewer.',
      en: 'Where rain is falling now, minutes old. Switching it on plays the last hour once; pale blue is snow. Open ocean and countries without radar stay empty. From RainViewer.',
    },
  },
  cams: {
    colour: '#ff9e5c',
    name: { ko: '웹캠', en: 'Webcams' },
    note: {
      ko: '산과 바다, 도시와 길의 지금 모습. 다가가면 그 둘레의 카메라가 더 나옵니다. 누르면 봅니다. Windy.com.',
      en: 'The view right now from mountains, coasts, cities and roads. Zoom in for more cameras nearby. Tap one to look. From Windy.com.',
    },
  },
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
  const loop = useWeather((s) => s.radarLoop)
  const [now] = useState(() => Date.now() / 1000)
  const quakes = useQuery({
    ...quakesQuery(source ?? NONE),
    enabled: Boolean(source),
  })
  const sky = useQuery({ ...planesQuery, enabled: live.includes('planes') })
  const count = live.includes('planes') ? sky.data?.list.length : undefined
  const strong = quakes.data?.filter(
    ([, , size, , seconds]) => size >= 5 && now - seconds < 86_400,
  ).length
  return (
    <>
      {LIVE.map((id) => (
        <Fragment key={id}>
          <Toggle
            colour={LIVE_NAMES[id].colour}
            label={pick(LIVE_NAMES[id].name)}
            tag={
              id === 'quakes' && strong !== undefined
                ? t('live.strong', { n: strong })
                : id === 'planes' && count
                  ? t('plane.air', { n: count.toLocaleString('en-US') })
                  : LIVE_NAMES[id].where && pick(LIVE_NAMES[id].where)
            }
            note={pick(LIVE_NAMES[id].note)}
            checked={live.includes(id)}
            onChange={(on) =>
              set({
                live: on ? [...live, id] : live.filter((item) => item !== id),
                ...(id === 'radar' && { radarLoop: false }),
              })
            }
          />
          {id === 'planes' && live.includes('planes') && (
            <Suspense>
              <PlaneFilter />
            </Suspense>
          )}
          {id === 'radar' && live.includes('radar') && (
            <button
              type="button"
              className={css.more}
              aria-pressed={loop}
              onClick={() => set({ radarLoop: !loop })}
            >
              {t(loop ? 'radar.stop' : 'radar.loop')}
            </button>
          )}
        </Fragment>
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
