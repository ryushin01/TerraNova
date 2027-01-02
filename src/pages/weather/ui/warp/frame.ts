// 다른 사이트로 넘어갈 때 빛줄기가 끊기지 않게, 떠나는 순간의 그림을 넘기고 받습니다.
// 우주 지도(Original Universe)도 같은 이름표(FRAME)를 씁니다. 두 사이트는 주소의 앞부분이 같아 sessionStorage를 함께 봅니다.

export const FRAME = 'warp-frame'
const WIDEST = 960

/** 지금 화면을 덮은 빛줄기를 한 장으로 남김. 못 남기면 받는 쪽이 바탕색으로 덮음 */
export function handOver() {
  const field = document.querySelector<HTMLCanvasElement>('canvas[data-warp]')
  const canvas = document.createElement('canvas')
  canvas.width = Math.min(WIDEST, window.innerWidth)
  canvas.height = Math.round(
    (canvas.width * window.innerHeight) / window.innerWidth,
  )
  const pen = canvas.getContext('2d')
  if (!field || !pen) return
  try {
    const { width, height } = canvas
    pen.save()
    // warp.module.css의 바탕과 같은 타원
    pen.scale(width, height)
    const ground = pen.createRadialGradient(0.5, 0.5, 0, 0.5, 0.5, Math.SQRT1_2)
    for (const [at, colour] of [
      [0, '#1d4273'],
      [0.09, '#16294a'],
      [0.3, '#0f1626'],
      [0.73, '#07080d'],
    ] as const)
      ground.addColorStop(at, colour)
    pen.fillStyle = ground
    pen.fillRect(0, 0, 1, 1)
    pen.restore()
    pen.drawImage(field, 0, 0, width, height)
    sessionStorage.setItem(FRAME, canvas.toDataURL('image/webp', 0.75))
  } catch {
    // 저장소가 막혀 있거나 가득 찼음
  }
}

/**
 * 화면을 처음 그리기 전에 도는 짧은 코드. 우주에서 왔으면 문서에 표시를 달아 첫 화면부터 덮고,
 * 넘겨받은 그림이 있으면 그것으로 덮습니다. React가 뜰 때까지 기다리면 그 사이 맨 지구가 보입니다.
 */
export const COVER_FIRST = `(function(){if(!/[?&]from=cosmos(&|$)/.test(location.search))return;var d=document.documentElement;d.setAttribute("data-arriving","");try{var f=sessionStorage.getItem("${FRAME}");sessionStorage.removeItem("${FRAME}");if(f&&f.indexOf("data:image/")===0)d.style.setProperty("--warp-frame",'url("'+f+'")')}catch(e){}})()`

/** React의 덮개가 자리를 잡은 뒤 첫 화면의 덮개를 치움 */
export function uncoverFirst() {
  document.documentElement.removeAttribute('data-arriving')
  document.documentElement.style.removeProperty('--warp-frame')
}
