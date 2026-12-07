// "페이지가 준비되기 전의 첫 입력"을 놓치지 않기 위한 작은 장치입니다.
//
// 배경: 3D 지구는 무거워서 처음에는 정지 이미지를 보여 주고, 사용자가 움직이면(또는 5초 뒤) 3D를 불러옵니다.
// 그런데 React가 화면을 넘겨받기(하이드레이션) 전에 사용자가 이미 마우스를 움직였다면 그 입력을 들을 코드가 아직 없습니다.
// 그래서 문서 머리에 아주 짧은 인라인 스크립트를 넣어 "입력이 있었다"는 표시만 남기고, 준비된 뒤에 그 표시를 읽습니다.

/** 이 중 하나라도 일어나면 3D 지구를 바로 불러옵니다. `as const`로 고정해 값 그대로의 타입(튜플)이 됩니다 */
export const WAKE_EVENTS = [
  'pointerdown',
  'pointermove',
  'keydown',
  'wheel',
  'touchstart',
  'scroll',
  'focusin',
] as const

/** 입력이 있었음을 적어 두는 window의 속성 이름 */
const FLAG = '__terraNovaWoke'

/**
 * 문서 머리에 넣는 인라인 스크립트(글자). 번들이 실행되기 전에 돌므로 import를 쓸 수 없어 한 줄짜리 즉시 실행 함수로 썼습니다.
 * 하는 일: 위 이벤트를 듣다가 하나라도 오면 window에 표시를 남기고 리스너를 모두 뗌.
 * capture: true는 다른 코드가 이벤트 전파를 막아도 먼저 듣게 하고, passive: true는 "스크롤을 막지 않겠다"는 약속으로 스크롤 성능을 지킵니다
 */
export const EARLY_WAKE_SCRIPT = `(()=>{const t=${JSON.stringify(WAKE_EVENTS)},o={capture:true,passive:true},w=()=>{window.${FLAG}=true;t.forEach(e=>removeEventListener(e,w,o))};t.forEach(e=>addEventListener(e,w,o))})()`

/** 준비되기 전에 입력이 있었는지. window에 직접 붙인 속성은 타입에 없으므로 Record로 바꿔 읽습니다 */
export function wokeEarly(): boolean {
  return (window as unknown as Record<string, unknown>)[FLAG] === true
}
