// 다국어(i18n = internationalization) 폴더의 공개 창구입니다.
// `export type`은 타입만 내보낸다는 뜻이라, 빌드하면 흔적 없이 사라집니다.

export { useLocale, useLocaleSync } from './locale'
export type { Locale } from './locale'
export { interpolate, numberLocale } from './translate'
export type { Params } from './translate'
