// 숫자를 사람이 읽기 좋은 글로 바꾸는 함수 모음입니다.
// Intl.NumberFormat은 브라우저에 내장된 서식 도구로, 천 단위 쉼표와 소수 자릿수를 맞춰 줍니다.

// 자주 쓰는 "소수 없는 서식"은 한 번만 만들어 다시 씁니다(만드는 비용이 꽤 큼)
const nf = new Intl.NumberFormat('ko-KR')

/** 천 단위 쉼표를 넣고 소수 자릿수를 고정합니다. 예: formatNumber(1234.5, 1) → "1,234.5" */
export function formatNumber(value: number, fractionDigits = 0): string {
  return new Intl.NumberFormat('ko-KR', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value)
}

/** 부호를 붙인 숫자. 예: +1.2, −0.5 (기준 대비 변화량을 보여 줄 때) */
export function formatSigned(value: number, fractionDigits = 1): string {
  // 절댓값으로 서식을 만든 뒤 부호를 직접 붙임
  const text = formatNumber(Math.abs(value), fractionDigits)
  if (value > 0) return `+${text}`
  // 하이픈(-)이 아니라 수학 빼기 기호(−)를 써서 글꼴에서 +와 폭이 맞게 함
  if (value < 0) return `−${text}`
  return text
}

/** 십억 달러 단위 금액. 1000 이상이면 조(T, trillion) 단위로 바꿔 짧게 보여 줍니다. 예: 1500 → "$1.50T" */
export function formatBillions(value: number): string {
  if (Math.abs(value) >= 1000) return `$${formatNumber(value / 1000, 2)}T`
  return `$${nf.format(Math.round(value))}B`
}

/** 백만 명 단위 인구. 1 미만이면 천 명 단위로 바꿉니다. 예: 0.35 → "350천 명" */
export function formatPopulation(millions: number): string {
  if (millions >= 1) return `${formatNumber(millions, 1)}백만 명`
  return `${nf.format(Math.round(millions * 1000))}천 명`
}
