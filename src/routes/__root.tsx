// 모든 주소에 공통인 최상위 라우트입니다. 문서의 <head>에 들어갈 제목·설명·공유 미리보기·아이콘을 여기서 정합니다.
// src/routes는 FSD의 층이 아니라 "주소와 페이지를 잇는 배선"만 두는 곳입니다.

import { createRootRoute } from '@tanstack/react-router'
import { RootDocument } from '@/app'
// `?url`: CSS 파일의 빌드된 주소만 받아 <link rel="stylesheet">로 겁니다
import appCss from '@/app/styles/index.css?url'
import { FEED_URL, OG_IMAGE, SITE_URL } from '@/shared/config'

// 검색 결과와 브라우저 탭에 보일 제목과 설명(사전 렌더링된 HTML에 그대로 들어감)
const TITLE = 'TerraNova · 지구 환경·재해 대응 시뮬레이터'
const DESCRIPTION =
  '3D 지구 위에서 해수면 상승, 화산 분화, 쓰나미, 지진, 소행성, 태양 폭풍을 일으키고 거대 구조물로 막아 보는 시뮬레이터'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      // 문자 인코딩과 모바일 화면 폭 맞춤(없으면 모바일에서 데스크톱 폭으로 축소돼 보임)
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: TITLE },
      { name: 'description', content: DESCRIPTION },
      // 모바일 브라우저의 주소창 색
      { name: 'theme-color', content: '#000000' },
      // Open Graph(og:*): 메신저·SNS에 링크를 붙였을 때의 미리보기 카드 정보. 공유 시나리오 링크(?s=…)도 같은 카드가 나옵니다
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: 'TerraNova' },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: DESCRIPTION },
      { property: 'og:url', content: SITE_URL },
      { property: 'og:locale', content: 'ko_KR' },
      { property: 'og:locale:alternate', content: 'en_US' },
      { property: 'og:image', content: OG_IMAGE.url },
      { property: 'og:image:width', content: String(OG_IMAGE.width) },
      { property: 'og:image:height', content: String(OG_IMAGE.height) },
      { property: 'og:image:alt', content: OG_IMAGE.alt },
      // 트위터(X) 카드용. 큰 이미지 카드로 보여 달라는 뜻
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: TITLE },
      { name: 'twitter:description', content: DESCRIPTION },
      { name: 'twitter:image', content: OG_IMAGE.url },
      { name: 'twitter:image:alt', content: OG_IMAGE.alt },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      // canonical: "이 페이지의 대표 주소는 여기"라고 검색 엔진에 알림. 공유 링크(?s=…)마다 다른 페이지로 색인되지 않게 모읍니다
      { rel: 'canonical', href: SITE_URL },
      // RSS 리더가 피드를 스스로 찾도록 알리는 링크(오늘의 지구와 릴리스 소식)
      {
        rel: 'alternate',
        type: 'application/rss+xml',
        title: 'TerraNova · 오늘의 지구와 릴리스 소식',
        href: FEED_URL,
      },
      // 아이콘·매니페스트 경로에는 배포 경로 접두사(BASE_URL)를 붙임. 매니페스트는 "홈 화면에 추가"할 때의 이름·아이콘 정보
      {
        rel: 'icon',
        href: `${import.meta.env.BASE_URL}favicon.png`,
        type: 'image/png',
      },
      {
        rel: 'manifest',
        href: `${import.meta.env.BASE_URL}manifest.webmanifest`,
      },
      {
        rel: 'apple-touch-icon',
        href: `${import.meta.env.BASE_URL}apple-touch-icon.png`,
      },
    ],
  }),
  // 문서 뼈대로 쓸 컴포넌트
  shellComponent: RootDocument,
})
