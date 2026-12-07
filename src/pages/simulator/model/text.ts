// 두 언어(한국어·영어)의 글을 함께 다루는 도우미입니다.
// 사건 기록은 언어를 바꿔도 지난 기록까지 새 언어로 보여야 하므로, 만들 때부터 두 언어를 함께 담아 둡니다.

import { getSite } from './site/data'
import { REGION_EN, SITE_EN } from './site/en'
import type { Site } from './site/types'
import { numberLocale } from '@/shared/i18n'
import type { Locale } from '@/shared/i18n'

/** 한국어·영어 글 한 쌍. Record<Locale, string>은 { ko: string; en: string }과 같습니다 */
export type Text = Record<Locale, string>

/** 두 글을 받아 Text로 묶습니다. ({ ko, en })은 { ko: ko, en: en }의 줄임(속성 이름과 변수 이름이 같을 때) */
export const both = (ko: string, en: string): Text => ({ ko, en })

/** 지점의 이름을 그 언어로 돌려줍니다. 지점 객체나 id 문자열 어느 쪽을 줘도 됩니다(`A | B`는 둘 중 하나를 받는다는 뜻) */
export function siteName(
  site: Site | string | undefined,
  locale: Locale,
): string {
  // 문자열이면 id로 보고 지점을 찾음. typeof로 확인하면 그 뒤의 타입이 좁혀집니다
  const s = typeof site === 'string' ? getSite(site) : site
  // 없는 지점이면 받은 id를 그대로 돌려줌(빈칸보다 낫도록)
  if (!s) return typeof site === 'string' ? site : ''
  // 영어 이름 표(SITE_EN)에 있으면 그것을, 없으면 한국어 이름을 씀. [0]은 이름, [1]은 설명입니다
  return locale === 'en' ? (SITE_EN[s.id]?.[0] ?? s.name) : s.name
}

/** 지점의 한 줄 설명. 도시처럼 note가 없는 지점도 있어 `'note' in site`로 필드가 있는지 먼저 확인합니다 */
export function siteNote(site: Site, locale: Locale): string {
  const note = 'note' in site ? site.note : ''
  return locale === 'en' ? (SITE_EN[site.id]?.[1] ?? note) : note
}

/** 대륙·권역 이름(예: "동아시아")을 그 언어로 */
export function regionName(region: string, locale: Locale): string {
  return locale === 'en' ? (REGION_EN[region] ?? region) : region
}

/** 지점 이름을 두 언어로 한꺼번에 */
export const names = (id: string): Text => ({
  ko: siteName(id, 'ko'),
  en: siteName(id, 'en'),
})

/** 지점 id 목록을 "서울, 부산"처럼 쉼표로 이은 이름으로 */
export const nameList = (ids: string[], locale: Locale) =>
  ids.map((id) => siteName(id, locale)).join(', ')

/** 숫자를 그 언어의 서식으로(천 단위 구분, 소수 자릿수 고정) */
export function num(value: number, locale: Locale, digits = 0): string {
  return value.toLocaleString(numberLocale(locale), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

/**
 * 같은 틀의 문장을 두 언어로 만듭니다. build 함수에 'ko'와 'en'을 한 번씩 넣어 부릅니다.
 * 사용 예: compose((l) => l === 'ko' ? `${이름} 완공` : `${name} completed`)
 */
export function compose(build: (locale: Locale) => string): Text {
  return { ko: build('ko'), en: build('en') }
}

/** 아직 보여 줄 글이 없을 때 쓰는 빈 값(매번 새 객체를 만들지 않도록 하나를 함께 씀) */
export const EMPTY_TEXT: Text = { ko: '', en: '' }
