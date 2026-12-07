// 이름표·지금 값·설명이 서로 연결된 슬라이더(범위 입력)입니다.

import { useId } from 'react'
import type { ReactNode } from 'react'
import { useEarlyInput } from '@/shared/lib'

interface RangeFieldProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
  // 화면 낭독기가 "22"가 아니라 "+2.2 m"처럼 단위까지 읽도록 넘기는 글
  /** 화면에 보이는 값 (예: "+1.2 m") */
  valueText: string
  description?: ReactNode
}

/** 슬라이더 한 줄. 원래 HTML의 input type="range"를 써서 키보드(화살표, Home, End)가 그대로 됩니다. */
export function RangeField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  valueText,
  description,
}: RangeFieldProps) {
  // label의 htmlFor와 input의 id를 같은 값으로 이어 주면, 이름표를 눌러도 슬라이더에 초점이 가고 낭독기가 이름을 읽습니다
  const id = useId()
  const descId = `${id}-desc`
  // 페이지가 준비되기 전에 사용자가 움직인 값이 있으면 받아 반영(그러지 않으면 React가 처음 값으로 되돌림)
  useEarlyInput(id, (early) => {
    const next = Number(early)
    if (Number.isFinite(next) && next !== value) onChange(next)
  })
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="label-caps">
          {label}
        </label>
        {/*
          보이는 값은 낭독기에서 숨김(aria-hidden): 같은 값을 input의 aria-valuetext로 이미 전하고 있어 두 번 읽히지 않게 합니다.
          output 태그를 쓰지 않는 까닭: output은 값이 바뀔 때마다 저절로 읽어 주는 영역(status)이라 슬라이더를 끄는 동안 계속 떠듭니다
        */}
        <span aria-hidden="true" className="display-num text-lg text-ice">
          {valueText}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        // aria-valuetext: 숫자 대신 읽어 줄 글
        aria-valuetext={valueText}
        // aria-describedby: 설명 문단의 id를 이어, 초점이 오면 설명도 읽게 함. 설명이 없으면 속성 자체를 뺍니다(undefined)
        aria-describedby={description ? descId : undefined}
        // event.target.value는 늘 문자열이라 Number로 바꿔 넘김
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-11 w-full cursor-pointer accent-accent"
      />
      {description ? (
        <p id={descId} className="text-xs leading-relaxed text-muted">
          {description}
        </p>
      ) : null}
    </div>
  )
}
