// 첫 화면('/') 라우트입니다. 파일 이름이 곧 주소입니다(파일 기반 라우팅: routes/index.tsx → '/').
// 이 폴더는 주소와 페이지를 "연결만" 하고, 화면의 내용은 pages 층에 있습니다.

import { createFileRoute } from '@tanstack/react-router'
import { EARLY_WAKE_SCRIPT, SimulatorPage } from '@/pages/simulator'
import { SITE_URL } from '@/shared/config'
import { EARLY_INPUT_SCRIPT } from '@/shared/lib'

export const Route = createFileRoute('/')({
  // head()에 인라인 스크립트 둘을 넣습니다. 둘 다 페이지가 준비(하이드레이션)되기 전의 입력을 적어 둡니다.
  // - EARLY_WAKE_SCRIPT: 첫 입력이 있었는지 → 준비되자마자 3D 지구를 불러옴(ui/globe/earlyWake.ts)
  // - EARLY_INPUT_SCRIPT: 슬라이더·셀렉트에 넣은 값 → 준비되면 그 값을 반영(shared/lib/hooks.ts)
  head: () => ({
    // canonical: "이 페이지의 대표 주소는 여기"라고 검색 엔진에 알림. 공유 링크(?s=…)마다 다른 페이지로 색인되지 않게 모읍니다
    links: [{ rel: 'canonical', href: SITE_URL }],
    scripts: [
      { children: EARLY_WAKE_SCRIPT },
      { children: EARLY_INPUT_SCRIPT },
    ],
  }),
  component: SimulatorPage,
})
