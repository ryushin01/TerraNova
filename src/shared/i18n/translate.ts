// 문구에 값을 끼워 넣고(보간), 언어에 맞는 숫자 서식 이름을 고르는 작은 함수들입니다.

import type { Locale } from './locale'

/** 문구에 끼워 넣을 값 묶음. Record<K, V>는 "키가 K, 값이 V인 객체" 타입입니다. 예: { count: 3, name: '부산' } */
export type Params = Record<string, string | number>

/**
 * "{name}님 안녕하세요" 같은 틀의 {name} 자리에 params.name 값을 넣습니다.
 * `params: Params = {}`는 기본값으로, 넘기지 않으면 빈 객체가 됩니다.
 */
export function interpolate(template: string, params: Params = {}): string {
  // 정규식 /\{(\w+)\}/g: 중괄호 안의 글자(\w+)를 찾아 괄호로 묶어 기억(캡처)하고, g는 "전부 찾기"입니다.
  // replace의 두 번째 인자로 함수를 주면 찾은 곳마다 불립니다(match는 "{name}" 전체, key는 "name")
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    // params에 그 키가 있으면 문자열로 바꿔 넣고, 없으면 원래 글자({name})를 그대로 둡니다(빠진 값이 눈에 보이게)
    key in params ? String(params[key]) : match,
  )
}

/**
 * 언어별 사전을 받아 "언어와 키를 주면 문구를 돌려주는 함수"를 만듭니다(함수를 돌려주는 함수).
 * <TKey extends string>은 제네릭: 사전에 있는 키 이름만 받도록 타입을 좁혀, 없는 키를 쓰면 컴파일 때 잡힙니다.
 */
export function createTranslator<TKey extends string>(
  dictionaries: Record<Locale, Record<TKey, string>>,
) {
  return (locale: Locale, key: TKey, params?: Params) =>
    interpolate(dictionaries[locale][key], params)
}

/** 숫자·날짜 서식(Intl)에 넘길 언어 이름 */
export function numberLocale(locale: Locale): string {
  return locale === 'ko' ? 'ko-KR' : 'en-US'
}
