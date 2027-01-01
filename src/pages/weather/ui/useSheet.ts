// 휴대폰에서 아래에서 올라오는 창: 손잡이를 끌어 높이를 바꾸거나 내려서 닫습니다.
// 끌지 못해도 되도록 손잡이는 누르면 크게·작게 바뀌는 단추이기도 합니다.

import { useRef, useState } from 'react'
import type { PointerEvent } from 'react'

/** 화면 높이에 대한 창의 높이(%). 처음 높이는 창마다 다름(층 54, 자리 47) */
const TALL = 90
/** 여기보다 낮게 내려놓으면 닫음 */
const SHUT = 34

export function useSheet(onClose: () => void, low = 54) {
  const [tall, setTall] = useState(false)
  const [pull, setPull] = useState<number>()
  const press = useRef<{ y: number; moved: boolean }>(undefined)
  const rest = tall ? TALL : low
  const heightAt = (y: number) =>
    Math.min(
      TALL,
      rest + (((press.current?.y ?? y) - y) / window.innerHeight) * 100,
    )
  return {
    tall,
    /** 창에 줄 CSS 변수 */
    style: { '--sheet': `${pull ?? rest}dvh` },
    pulling: pull !== undefined,
    grip: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        press.current = { y: event.clientY, moved: false }
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        const from = press.current
        if (!from) return
        if (Math.abs(event.clientY - from.y) > 5) from.moved = true
        if (from.moved) setPull(heightAt(event.clientY))
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => {
        const from = press.current
        if (from?.moved) {
          const at = heightAt(event.clientY)
          if (at < SHUT) onClose()
          else setTall(at > (low + TALL) / 2)
        }
        setPull(undefined)
        // 바로 뒤에 오는 누름(click)이 끌기였는지 알 수 있게 조금 늦게 지움
        setTimeout(() => (press.current = undefined))
      },
      onPointerCancel: () => {
        press.current = undefined
        setPull(undefined)
      },
      onClick: () => {
        if (!press.current?.moved) setTall(!tall)
      },
    },
  }
}
