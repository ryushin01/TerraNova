// 여럿 중 하나를 고르는 선택 묶음입니다. 겉모습은 버튼 같지만 실제로는 라디오 버튼이라,
// 키보드(화살표 키)와 화면 낭독기가 "묶음 중 몇 번째"인지까지 저절로 알려 줍니다.

import { useId } from 'react'
import { cn } from '@/shared/lib'

/** 선택지 하나. <T extends string>은 제네릭으로, 값의 종류('low' | 'high' 등)를 부르는 쪽이 정하게 합니다 */
export interface Choice<T extends string> {
  value: T
  label: string
  hint?: string
}

interface ChoiceGroupProps<T extends string> {
  legend: string
  value: T
  choices: Array<Choice<T>>
  onChange: (value: T) => void
  columns?: 1 | 2 | 3 | 4 | 5
  /** 범례를 화면에서 숨김 (접근 이름은 유지) */
  hideLegend?: boolean
}

/**
 * fieldset(묶음) + legend(묶음 이름) + 라디오 버튼들.
 * div와 클릭 핸들러로 흉내 내지 않고 원래 HTML 요소를 쓰면 접근성이 공짜로 따라옵니다.
 */
export function ChoiceGroup<T extends string>({
  legend,
  value,
  choices,
  onChange,
  columns = 2,
  hideLegend = false,
}: ChoiceGroupProps<T>) {
  // useId: 이 컴포넌트만의 고유한 문자열을 만듦. 같은 name을 가진 라디오끼리 한 묶음이 되므로,
  // 화면에 선택 묶음이 여러 개 있어도 서로 섞이지 않게 합니다(서버와 브라우저에서 같은 값이 나옴)
  const name = useId()
  // 칸 수 → 클래스. `grid-cols-${columns}`처럼 조립하지 않는 까닭: Tailwind는 소스에 글자 그대로 적힌 클래스만 CSS로 만듭니다
  const cols = {
    1: 'grid-cols-1',
    2: 'grid-cols-2',
    3: 'grid-cols-3',
    4: 'grid-cols-4',
    5: 'grid-cols-5',
  }[columns]
  return (
    <fieldset className="grid gap-2">
      {/* sr-only: 화면에는 안 보이지만 화면 낭독기는 읽음(범례를 숨겨도 묶음의 이름은 남김) */}
      <legend className={cn('label-caps mb-2', hideLegend && 'sr-only')}>
        {legend}
      </legend>
      <div className={cn('grid gap-1.5', cols)}>
        {choices.map((choice) => {
          const checked = choice.value === value
          return (
            // label로 input을 감싸면 글자를 눌러도 라디오가 선택됩니다.
            // relative: 숨긴 input(sr-only는 absolute)이 늘 자기 label 안에 있게 합니다. 없으면 스크롤되는 패널에서 초점 위치가 엉뚱한 곳으로 잡힙니다
            <label
              key={choice.value}
              className={cn(
                // has-[:focus-visible]: 안의 input이 키보드 초점을 받으면 label에 외곽선을 그림(input은 숨겨져 있으므로)
                'relative flex min-h-11 cursor-pointer flex-col justify-center rounded-xs border px-3 py-2 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent',
                checked
                  ? 'border-accent bg-accent/10 text-ice'
                  : 'border-line text-muted hover:border-line-strong hover:text-ice',
              )}
            >
              <input
                type="radio"
                name={name}
                value={choice.value}
                checked={checked}
                // 제어 컴포넌트: checked는 부모가 준 value로 정하고, 바뀌면 onChange로 부모에게 알립니다
                onChange={() => onChange(choice.value)}
                className="sr-only"
              />
              <span className="text-sm font-semibold">{choice.label}</span>
              {/* hint가 있을 때만 작은 설명을 그림. JSX에서 조건부로 그릴 때는 `조건 ? <A /> : null` */}
              {choice.hint ? (
                <span className="text-xs text-muted">{choice.hint}</span>
              ) : null}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
