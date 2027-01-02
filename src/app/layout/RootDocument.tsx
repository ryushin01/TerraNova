// 모든 페이지를 감싸는 HTML 문서 뼈대(<html>, <head>, <body>)입니다.
// TanStack Start는 이 컴포넌트로 빌드 때 HTML을 미리 만들고(사전 렌더링), 브라우저에서 같은 컴포넌트로 이어받습니다(하이드레이션).

import { QueryClientProvider } from '@tanstack/react-query'
import { HeadContent, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'
// `?url`을 붙여 가져오면 CSS를 페이지에 넣지 않고 "빌드된 파일의 주소"만 문자열로 받습니다(나중에 필요할 때 직접 붙이려고)
import restFontsCss from '../styles/fonts/paperlogy-rest.css?url'
import { queryClient } from '@/shared/api'
import { useReloadOnStaleBuild } from './useReloadOnStaleBuild'
import { useRestFonts } from './useRestFonts'

/** children: 이 뼈대 안에 그려질 페이지. ReactNode는 "React가 그릴 수 있는 모든 것"의 타입입니다 */
export function RootDocument({ children }: { children: ReactNode }) {
  // 화면에 쓰는 글자만 담은 글꼴은 처음부터, 나머지 한글 글꼴은 한가할 때 붙임
  useRestFonts(restFontsCss)
  // 새 버전이 배포돼 옛 코드 조각이 사라졌으면 한 번 다시 불러옴
  useReloadOnStaleBuild()
  return (
    // 첫 값은 한국어. 저장된 언어는 useLocaleSync가 브라우저에서 바꿉니다
    // 우주에서 넘어오면 첫 화면을 덮으려고 이 태그에 표시가 먼저 달림(pages/weather/ui/warp/frame.ts)
    <html lang="ko" suppressHydrationWarning>
      <head>
        {/* 라우트의 head()가 정한 제목·메타·스타일 링크가 여기에 들어감 */}
        <HeadContent />
      </head>
      <body>
        {/* QueryClientProvider: 아래의 모든 컴포넌트가 같은 쿼리 캐시를 쓰게 해 줌(React의 Context로 내려보냄) */}
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
        {/* 앱 코드(스크립트 태그)가 들어가는 자리 */}
        <Scripts />
      </body>
    </html>
  )
}
