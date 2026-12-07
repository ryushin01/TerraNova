// 화면을 그리다 예외가 났을 때 빈 화면 대신 보여 주는 오류 화면입니다(라우터의 기본 오류 화면으로 등록, src/router.tsx).
// app 층에 두는 까닭: 어느 페이지에서 난 오류든 받는, 앱 전체에 걸친 화면이기 때문입니다.

import { useEffect } from 'react'
import type { ErrorComponentProps } from '@tanstack/react-router'
import { useLocale, useLocaleSync } from '@/shared/i18n'
import { useDocumentTitle } from '@/shared/lib'
import {
  Button,
  ButtonIndicator,
  MessageScreen,
  buttonClasses,
} from '@/shared/ui'
// 이 화면의 문구. 시뮬레이터의 문구 표(pages/simulator)는 app 층에서 가져올 수 없어(FSD의 층 규칙은 위에서 아래로만) 여기에 따로 둡니다

const TEXT = {
  ko: {
    title: '문제가 생겼습니다',
    description:
      '화면을 그리다가 오류가 났습니다. 다시 시도하거나 처음 화면으로 돌아가세요. 계속되면 새로고침해 주세요.',
    retry: '다시 시도',
    home: '처음 화면으로',
    tagline: '지구 환경·재해 대응 시뮬레이터',
  },
  en: {
    title: 'Something went wrong',
    description:
      'An error occurred while drawing this screen. Try again or go back to the start. If it keeps happening, reload the page.',
    retry: 'Try again',
    home: 'Back to start',
    tagline: 'Planetary climate & disaster simulator',
  },
} as const

/** 오류 화면. 라우터가 error(난 오류)와 reset(다시 그려 보는 함수)을 넘겨줍니다 */
export function AppErrorPage({ error, reset }: ErrorComponentProps) {
  // 저장된 언어를 불러오고 <html lang>을 맞춤
  useLocaleSync()
  const locale = useLocale((s) => s.locale)
  const text = TEXT[locale]
  useEffect(() => {
    // 사용자에게는 쉬운 안내만 보여 주고, 원인을 찾을 수 있게 개발자 도구의 콘솔에는 오류를 남깁니다
    console.error(error)
  }, [error])
  // 브라우저 탭 제목. 페이지마다 제목이 달라야 낭독기 사용자가 어느 화면인지 압니다
  useDocumentTitle(`${text.title} · TerraNova`)
  return (
    <MessageScreen
      label="Error"
      title={text.title}
      description={text.description}
      tagline={text.tagline}
    >
      <Button variant="primary" onClick={reset}>
        {text.retry}
      </Button>
      {/*
        "처음 화면으로"는 라우터 링크가 아니라 일반 링크(문서 전체를 새로 불러옴)로 둡니다. 오류가 난 앱 상태를 버리고 처음부터 다시 만들기 위해서입니다.
        버튼처럼 보이지만 이동이므로 a 태그를 쓰고 모양만 버튼 클래스를 입힙니다
      */}
      <a href={import.meta.env.BASE_URL} className={buttonClasses()}>
        <ButtonIndicator />
        {text.home}
      </a>
    </MessageScreen>
  )
}
