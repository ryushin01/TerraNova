// 나머지 한글 글꼴을 늦게 붙이는 훅입니다.
//
// 배경: 한글 글꼴은 글자가 1만 자가 넘어 통째로 받으면 무겁습니다. 그래서 둘로 나눴습니다.
// - 화면에 실제로 쓰는 글자만 담은 작은 파일: 첫 화면과 함께 받음(pnpm fonts가 만듦)
// - 나머지 글자: 조각으로 나눠 두고, 그 글자가 화면에 나올 때만 브라우저가 해당 조각을 받음(unicode-range)
// 나머지 글자가 필요한 때는 사용자가 시나리오 이름을 직접 입력했을 때 정도라, 그 CSS는 급하지 않습니다.

import { useEffect } from 'react'
import { runWhenIdleAfterLoad } from '@/shared/lib'

/** 페이지를 다 받은 뒤 기다리는 시간(ms). 3D 묶음 미리 받기와 같은 때에 붙여 첫 화면 그리기와 겹치지 않게 합니다. 그 아래는 "한가해지기를 기다리는 한도" */
const DELAY_MS = 1000
const IDLE_TIMEOUT_MS = 2000

/** 나머지 글꼴의 CSS를 페이지를 다 받고 한가할 때 문서에 붙입니다. href는 그 CSS 파일의 주소 */
export function useRestFonts(href: string) {
  useEffect(() => {
    let link: HTMLLinkElement | undefined
    const attach = () => {
      // link 태그를 직접 만들어 head에 붙임(React가 그리는 화면 밖의 일이라 DOM을 직접 다룹니다)
      link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = href
      // media를 print(인쇄용)로 걸면 브라우저가 "지금 화면에는 필요 없는 CSS"로 보고 가장 낮은 우선순위로 받습니다.
      // 다 받은 뒤(onload) all로 바꿔 화면에 적용합니다. 화면 그리기를 막지 않고 CSS를 받는 잘 알려진 방법입니다
      link.media = 'print'
      link.onload = () => {
        if (link) link.media = 'all'
      }
      document.head.append(link)
    }
    const cancel = runWhenIdleAfterLoad(attach, {
      delayMs: DELAY_MS,
      timeoutMs: IDLE_TIMEOUT_MS,
    })
    // 정리: 예약을 취소하고, 이미 붙였다면 link를 뗌
    return () => {
      cancel()
      link?.remove()
    }
  }, [href])
}
