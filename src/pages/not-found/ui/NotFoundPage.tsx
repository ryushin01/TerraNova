// 없는 주소로 들어왔을 때의 화면(404)입니다.
// GitHub Pages는 없는 주소에 404.html을 보여 주는데, 그 파일도 이 앱의 빈 껍데기(SPA 셸)라 결국 이 화면이 그려집니다.

import { useSyncExternalStore } from 'react'
import { Link } from '@tanstack/react-router'
import { useLocale, useLocaleSync } from '@/shared/i18n'
import { useDocumentTitle } from '@/shared/lib'
import { ButtonIndicator, MessageScreen, buttonClasses } from '@/shared/ui'
// 이 화면의 문구(한국어·영어)

const TEXT = {
  ko: {
    title: '페이지를 찾을 수 없습니다',
    description:
      '주소가 바뀌었거나 없는 페이지입니다. 처음 화면에서 지구를 다시 살펴보세요.',
    home: '처음 화면으로',
    tagline: '지구 환경·재해 대응 시뮬레이터',
  },
  en: {
    title: 'Page not found',
    description:
      'This address has moved or never existed. Head back to the start and explore the Earth again.',
    home: 'Back to start',
    tagline: 'Planetary climate & disaster simulator',
  },
} as const

// 구독할 것이 없을 때 쓰는 빈 구독 함수
const subscribeNothing = () => () => {}

/**
 * "본문이 빈 SPA 셸(404.html)을 하이드레이션하는 중인지"를 알려 줍니다.
 *
 * 배경: 하이드레이션은 서버가 만든 HTML과 React가 그리려는 화면이 같아야 합니다.
 * 404.html에는 본문(main)이 없으므로, 그 HTML을 넘겨받는 동안에는 React도 아무것도 그리지 않아야(null) 어긋나지 않습니다.
 * useSyncExternalStore의 세 번째 인자(서버 스냅숏)는 하이드레이션 때 브라우저에서도 쓰입니다. 이 점을 이용해
 * "하이드레이션 중이고 받은 HTML에 main이 없으면 true"를 만들고, 하이드레이션이 끝나면 두 번째 인자(false)로 바뀌어 곧바로 화면을 그립니다.
 * 서버에서 그린 404(본문 있음)와 화면 이동으로 온 404는 처음부터 그립니다
 */
function useHydratingEmptyShell(): boolean {
  return useSyncExternalStore(
    subscribeNothing,
    () => false,
    () => typeof document !== 'undefined' && !document.querySelector('main'),
  )
}

/** 404 화면 */
export function NotFoundPage() {
  useLocaleSync()
  const locale = useLocale((s) => s.locale)
  const text = TEXT[locale]
  const hydratingShell = useHydratingEmptyShell()
  useDocumentTitle(`${text.title} · TerraNova`)
  // 훅은 조건문보다 먼저, 늘 같은 순서로 불러야 합니다(훅의 규칙). 그래서 일찍 돌아가는 return은 훅들 뒤에 둡니다
  if (hydratingShell) return null
  return (
    <MessageScreen
      label="404"
      title={text.title}
      description={text.description}
      tagline={text.tagline}
    >
      {/* 라우터의 Link: 문서를 새로 받지 않고 화면만 바꿉니다. 이 이동에서 화면 전환(겹쳐 바뀜)이 일어납니다 */}
      <Link to="/" className={buttonClasses({ variant: 'primary' })}>
        <ButtonIndicator variant="primary" />
        {text.home}
      </Link>
    </MessageScreen>
  )
}
