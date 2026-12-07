interface IdleOptions {
  /** 페이지를 다 받은 뒤(load) 기다릴 시간 */
  delayMs: number
  /** 브라우저가 계속 바빠도 이 시간이 지나면 실행 */
  timeoutMs: number
}

/**
 * 급하지 않은 일을 "페이지를 다 받고 → delayMs 뒤 → 브라우저가 한가할 때" 한 번 실행합니다.
 * 첫 화면을 그리는 일과 겹치지 않게 미루려는 것입니다(나머지 글꼴 붙이기, 3D 묶음 미리 받기).
 *
 * 돌려주는 함수를 부르면 아직 실행하지 않은 일을 취소합니다. 이펙트의 정리 함수로 그대로 돌려주면 됩니다.
 */
export function runWhenIdleAfterLoad(
  run: () => void,
  { delayMs, timeoutMs }: IdleOptions,
): () => void {
  // AbortController: "그만"이라는 신호를 여러 곳에 한 번에 전하는 표준 도구.
  // abort()를 부르면 signal을 넘겨받은 이벤트 리스너가 저절로 떼어집니다(removeEventListener를 따로 부르지 않음)
  const abort = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  let idle: number | undefined

  const schedule = () => {
    timer = setTimeout(() => {
      // requestIdleCallback은 Safari 등에 없을 수 있어 있는지 먼저 확인하고, 없으면 바로 실행
      if (typeof window.requestIdleCallback === 'function')
        idle = window.requestIdleCallback(run, { timeout: timeoutMs })
      else run()
    }, delayMs)
  }

  // 이미 다 받은 페이지면 바로 예약하고, 아니면 load 이벤트를 한 번만 기다림
  if (document.readyState === 'complete') schedule()
  else
    window.addEventListener('load', schedule, {
      once: true,
      signal: abort.signal,
    })

  return () => {
    abort.abort()
    clearTimeout(timer)
    if (idle !== undefined) window.cancelIdleCallback(idle)
  }
}
