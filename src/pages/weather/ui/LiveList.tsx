// '지금' 탭: 태풍·지진·산불·오로라·위성을 켜고 끕니다.

import { LIVE } from '../model/layers'
import type { Live } from '../model/layers'
import { set } from '../model/store'
import type { Text } from '../model/text'
import { Toggle } from './TopBar'
import { useT } from './i18n'

const NAMES: Record<Live, { name: Text; note: Text }> = {
  cyclones: {
    name: { ko: '태풍·허리케인', en: 'Cyclones' },
    note: {
      ko: '지금 도는 열대 저기압과 경보 단계',
      en: 'Tropical cyclones now, with their alert level',
    },
  },
  quakes: {
    name: { ko: '지진', en: 'Earthquakes' },
    note: {
      ko: '지난 7일의 규모 2.5 넘는 지진',
      en: 'Magnitude 2.5 and up over the past 7 days',
    },
  },
  fires: {
    name: { ko: '산불', en: 'Fires' },
    note: {
      ko: '지난 24시간 위성이 본 뜨거운 곳. 화산과 가스 불꽃도 섞임',
      en: 'Heat seen from space in 24 hours, including volcanoes and gas flares',
    },
  },
  aurora: {
    name: { ko: '오로라', en: 'Aurora' },
    note: {
      ko: '밤 쪽 극지방에서 볼 수 있는 확률',
      en: 'Chance of seeing it on the night side near the poles',
    },
  },
  satellites: {
    name: { ko: '위성', en: 'Satellites' },
    note: {
      ko: '맨눈에 보이는 밝은 위성과 우주 정거장',
      en: 'Space stations and the brightest satellites',
    },
  },
}

export function LiveList({ live }: { live: readonly Live[] }) {
  const { pick } = useT()
  return LIVE.map((id) => (
    <Toggle
      key={id}
      label={pick(NAMES[id].name)}
      note={pick(NAMES[id].note)}
      checked={live.includes(id)}
      onChange={(on) =>
        set({ live: on ? [...live, id] : live.filter((item) => item !== id) })
      }
    />
  ))
}
