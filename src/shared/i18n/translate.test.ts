// translate.ts의 테스트입니다. 검사하는 주제: i18n.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).

import { createTranslator, interpolate } from './translate'

describe('i18n', () => {
  it('자리 표시를 값으로 바꾸고, 없는 값은 그대로 둔다', () => {
    expect(interpolate('{city} 침수 (+{m}m)', { city: '도쿄', m: 2 })).toBe(
      '도쿄 침수 (+2m)',
    )
    expect(interpolate('{x} 남음')).toBe('{x} 남음')
  })

  it('언어별 사전을 고른다', () => {
    const t = createTranslator({
      ko: { hi: '안녕 {name}' },
      en: { hi: 'Hello {name}' },
    })
    expect(t('en', 'hi', { name: 'Earth' })).toBe('Hello Earth')
    expect(t('ko', 'hi', { name: '지구' })).toBe('안녕 지구')
  })
})
