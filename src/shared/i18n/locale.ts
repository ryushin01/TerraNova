// 화면 언어(한국어·영어)를 기억하는 상태 저장소입니다.
// zustand: 컴포넌트 바깥에 상태를 두고, 필요한 컴포넌트만 그 값을 구독하게 해 주는 작은 상태 관리 도구.
// create()가 돌려준 useLocale은 훅이면서(컴포넌트 안에서 값을 읽음) 저장소이기도 합니다(useLocale.setState로 밖에서 바꿈).

import { useEffect } from 'react'
import { create } from 'zustand'
import { readMigrated } from '@/shared/lib'

/** 지원하는 언어. 이 둘 말고 다른 문자열은 타입 검사에서 걸립니다 */
export type Locale = 'ko' | 'en'

/** 언어를 저장하는 localStorage 키 */
const STORAGE_KEY = 'terranova:locale'
/** 이름을 바꾸기 전(EARTH_PLAN 시절)의 키. 옛 방문자의 설정을 옮겨 오려고 남겨 둡니다 */
const LEGACY_STORAGE_KEY = 'earth-plan:locale'
/** 실제로 쓸 키. 옛 키에서 새 키로 옮기지 못했으면(저장 공간 부족 등) 옛 키에 계속 씁니다. 값이 바뀌므로 const가 아니라 let */
let storageKey = STORAGE_KEY

/** 저장소의 모양: 지금 언어와, 언어를 바꾸는 함수 */
interface LocaleState {
  locale: Locale
  setLocale: (locale: Locale) => void
}

/**
 * 화면 언어 저장소.
 * 처음 값을 'ko'로 고정하는 까닭: 사전 렌더링(빌드 때 HTML을 미리 만듦)은 한국어로 하고,
 * 브라우저가 그 HTML을 넘겨받을 때(하이드레이션) 같은 값이어야 "서버 HTML과 다르다"는 오류가 나지 않습니다.
 * 저장된 언어는 그 뒤에 useLocaleSync가 읽어 바꿉니다.
 */
export const useLocale = create<LocaleState>()((set) => ({
  locale: 'ko',
  setLocale: (locale) => {
    // set({ locale }): { locale: locale }을 줄여 쓴 것. 저장소 값을 바꾸면 구독 중인 컴포넌트가 다시 그려집니다
    set({ locale })
    // localStorage는 사생활 보호 모드 등에서 예외를 던질 수 있어 try로 감쌉니다
    try {
      window.localStorage.setItem(storageKey, locale)
    } catch {
      // 저장이 막혀도 이번 화면에서는 바뀐 언어를 씀
    }
  },
}))

/**
 * 저장된 언어를 불러오고 <html lang>을 맞춥니다. 페이지마다 맨 위에서 한 번 부릅니다.
 * lang 속성은 화면 낭독기가 어떤 언어로 읽을지 정하므로 접근성에 중요합니다.
 */
export function useLocaleSync() {
  // (s) => s.locale: 저장소에서 locale만 골라 구독(선택자). 다른 값이 바뀔 때는 다시 그리지 않습니다
  const locale = useLocale((s) => s.locale)
  // 빈 의존성 배열([]): 처음 화면에 붙을 때 한 번만 실행. localStorage는 브라우저에만 있으므로 이펙트 안에서 읽습니다
  useEffect(() => {
    try {
      const stored = readMigrated(
        window.localStorage,
        STORAGE_KEY,
        LEGACY_STORAGE_KEY,
      )
      storageKey = stored.key
      const saved = stored.value
      // 저장된 값이 우리가 아는 언어일 때만 받아들임(누가 저장소를 고쳐 이상한 값을 넣었을 수 있음)
      if (saved === 'en' || saved === 'ko')
        useLocale.setState({ locale: saved })
    } catch {
      // 무시
    }
  }, [])
  // 언어가 바뀔 때마다 문서의 lang 속성을 맞춤
  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])
}
