// 단위 테스트를 시작하기 전에 한 번 실행되는 준비 파일입니다(vitest.config.ts의 setupFiles).
// - jest-dom: toBeInTheDocument(), toHaveAttribute() 같은 DOM용 확인 함수를 더합니다.
// - cleanup: 테스트가 끝날 때마다 그려 둔 화면을 지워, 다음 테스트에 남지 않게 합니다.

import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})

// jsdom에는 matchMedia가 없어, 기본값(어떤 조건에도 맞지 않음)으로 채움. 테스트마다 바꿔 쓸 수 있음
if (typeof window.matchMedia !== 'function') {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
}
