// HistoryChart.tsx의 테스트입니다. 검사하는 주제: HistoryChart.
// 읽는 법: describe는 묶음, it은 검사 하나입니다. it의 제목이 곧 "지켜야 할 동작"을 적은 문장이라, 제목만 훑어도 이 코드가 무엇을 약속하는지 알 수 있습니다.
// describe·it·expect·vi는 가져오지 않고 씁니다(vitest.config.ts의 globals: true).
// 사용자 입력 흉내(@testing-library/user-event): 클릭·타이핑·Tab 키를 실제 사용자처럼 차례로 일으킵니다. 이벤트 하나만 쏘는 fireEvent보다 실제 동작에 가깝습니다.
// 요소는 역할과 이름으로 찾습니다(getByRole). 클래스나 테스트용 id가 아니라 화면 낭독기가 보는 것과 같은 기준이라, 테스트가 통과하면 접근성도 함께 확인됩니다(Testing Library 원칙: 구현이 아니라 사용자가 보는 동작을 검사).

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HistoryChart } from './HistoryChart'

const points = Array.from({ length: 30 }, (_, i) => ({
  year: 2030 + i,
  seaLevel: i * 0.01,
  warming: 1.3 + i * 0.02,
  floodedCities: Math.floor(i / 10),
}))

describe('HistoryChart', () => {
  it('기록이 적으면 안내만 보여 준다', () => {
    render(<HistoryChart points={points.slice(0, 1)} />)
    expect(screen.getByText(/재생하면/)).toBeInTheDocument()
  })

  it('그래프 제목과 최신 값, 표 보기를 제공한다', async () => {
    render(<HistoryChart points={points} />)
    expect(screen.getByText('해수면 (m)')).toBeInTheDocument()
    expect(screen.getByText('평균 기온 (°C)')).toBeInTheDocument()
    await userEvent.click(screen.getByText('표로 보기'))
    const table = screen.getByRole('table', {
      name: /해수면, 평균 기온, 침수 도시/,
    })
    expect(table).toHaveTextContent('+0.29m')
    expect(screen.getAllByRole('row').length).toBeLessThanOrEqual(14)
  })
})
