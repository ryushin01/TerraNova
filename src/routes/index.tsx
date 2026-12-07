// 첫 화면('/') 라우트입니다. 파일 이름이 곧 주소입니다(파일 기반 라우팅: routes/index.tsx → '/').
// 이 폴더는 주소와 페이지를 "연결만" 하고, 화면의 내용은 pages 층에 있습니다.

import { createFileRoute } from '@tanstack/react-router'
import { EARLY_WAKE_SCRIPT, SimulatorPage } from '@/pages/simulator'

export const Route = createFileRoute('/')({
  // head()에 인라인 스크립트를 넣습니다: 페이지가 준비(하이드레이션)되기 전의 첫 입력을 기록해 두면, 준비되자마자 3D 지구를 불러올 수 있습니다(ui/globe/earlyWake.ts)
  head: () => ({ scripts: [{ children: EARLY_WAKE_SCRIPT }] }),
  component: SimulatorPage,
})
