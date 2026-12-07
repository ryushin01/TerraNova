// 이름표가 붙은 선택 상자(드롭다운)입니다. 직접 만든 목록이 아니라 원래 HTML의 select를 써서
// 모바일에서는 기기의 선택 화면이 뜨고, 키보드·낭독기도 그대로 됩니다.

import { useId } from 'react'
import { useEarlyInput } from '@/shared/lib'

/** 선택지 하나. group이 있으면 같은 group끼리 묶어 보여 줍니다(예: 대륙별 도시) */
export interface SelectOption {
  value: string
  label: string
  group?: string
}

interface SelectFieldProps {
  label: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  description?: string
}

/** 선택 상자. 그룹이 있는 선택지는 optgroup으로 묶습니다. */
export function SelectField({
  label,
  value,
  options,
  onChange,
  description,
}: SelectFieldProps) {
  const id = useId()
  // 페이지가 준비되기 전에 고른 값이 있으면 받아 반영(목록에 있는 값일 때만)
  useEarlyInput(id, (early) => {
    if (early !== value && options.some((o) => o.value === early))
      onChange(early)
  })
  // 그룹 이름을 겹치지 않게 뽑음: Set은 같은 값을 한 번만 담고, [...set]으로 다시 배열로 폅니다. 그룹 없는 것은 ''
  const groups = [...new Set(options.map((o) => o.group ?? ''))]
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="label-caps">
        {label}
      </label>
      {/*
        브라우저 기본 화살표는 위치를 맞출 수 없어 지우고(appearance-none) 직접 그립니다.
        화살표와 칸 오른쪽 끝 사이를 글자와 칸 왼쪽 끝 사이(테두리 1px + 여백 12px)와 같게 맞춥니다
      */}
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-describedby={description ? `${id}-desc` : undefined}
          className="min-h-11 w-full appearance-none rounded-xs border border-line-strong bg-panel-solid py-0 pr-9 pl-3 text-sm text-ice hover:border-ice"
        >
          {/* 그룹 이름이 있으면 optgroup 안에, 없으면 그냥 option으로 그림. 배열의 map으로 목록을 만들 때는 key가 필요합니다 */}
          {groups.map((group) =>
            group ? (
              <optgroup key={group} label={group}>
                {options
                  .filter((o) => o.group === group)
                  .map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
              </optgroup>
            ) : (
              options
                .filter((o) => !o.group)
                .map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))
            ),
          )}
        </select>
        {/* 아래 화살표. pointer-events-none: 화살표를 눌러도 클릭이 뒤의 select로 지나가게 함 */}
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="pointer-events-none absolute top-1/2 right-[calc(0.75rem+1px)] size-4 -translate-y-1/2 text-ice"
        >
          <path
            d="M3.5 6l4.5 4.5L12.5 6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="square"
          />
        </svg>
      </div>
      {description ? (
        <p id={`${id}-desc`} className="text-xs leading-relaxed text-muted">
          {description}
        </p>
      ) : null}
    </div>
  )
}
