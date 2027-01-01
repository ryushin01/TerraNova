// 날씨 지구본('/weather') 라우트입니다. 주소와 페이지를 잇고, 이 화면의 제목·설명·미리보기를 정합니다.

import { createFileRoute } from '@tanstack/react-router'
import { WeatherPage } from '@/pages/weather'
import { SITE_URL } from '@/shared/config'

const TITLE = 'TerraNova · 날씨 지구본'
const DESCRIPTION =
  '3D 지구 위에서 보는 열흘의 세계 예보. 기온·비·바람·파도와 위성 구름, 도시마다 시간별 예보와 평년 비교, 물때까지'

export const Route = createFileRoute('/weather')({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: 'description', content: DESCRIPTION },
      { name: 'theme-color', content: '#02040a' },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: DESCRIPTION },
      { property: 'og:url', content: `${SITE_URL}weather/` },
      { name: 'twitter:title', content: TITLE },
      { name: 'twitter:description', content: DESCRIPTION },
    ],
    links: [{ rel: 'canonical', href: `${SITE_URL}weather/` }],
  }),
  component: WeatherPage,
})
