// 클래스 이름을 이어 붙이는 작은 도우미입니다(cn = class names).
// 조건에 따라 클래스를 넣고 빼는 코드를 읽기 쉽게 합니다. 예: cn('btn', active && 'on') → active가 false면 'btn'

/**
 * ...classes는 나머지 매개변수: 인자를 몇 개든 받아 배열로 모읍니다.
 * filter(Boolean)은 false·null·undefined·빈 문자열 같은 "거짓 같은 값"을 걸러 내고, join(' ')이 공백으로 잇습니다.
 */
export function cn(
  ...classes: Array<string | false | null | undefined>
): string {
  return classes.filter(Boolean).join(' ')
}
