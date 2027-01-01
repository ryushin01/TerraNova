// style 속성에 CSS 변수(--이름)를 줄 수 있게 React의 형을 넓힙니다.

import 'react'

declare module 'react' {
  interface CSSProperties {
    [name: `--${string}`]: string | number | undefined
  }
}
