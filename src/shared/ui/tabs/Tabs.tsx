// 탭 UI입니다. 접근성 표준 문서(WAI-ARIA Authoring Practices, 줄여서 APG)의 탭 패턴을 따릅니다:
// - 역할: tablist(탭 줄) / tab(탭 하나) / tabpanel(내용 칸). 서로 aria-controls·aria-labelledby로 이어 줍니다.
// - 키보드: Tab 키로는 "선택된 탭 하나"에만 들어오고(roving tabindex), 화살표·Home·End로 탭 사이를 옮깁니다.
// - 자동 활성화: 화살표로 옮기면 바로 그 탭이 선택됩니다.

import { Activity, useId, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { cn } from '@/shared/lib'

/** 탭 하나: id, 탭에 보일 이름, 내용 */
export interface TabItem {
  id: string
  label: string
  content: ReactNode
}

/** Tabs가 받는 값. 선택된 탭(value)을 부모가 들고 있는 "제어 컴포넌트"입니다 */
interface TabsProps {
  items: TabItem[]
  value: string
  onChange: (id: string) => void
  /** 탭 목록의 접근 이름 */
  label: string
  className?: string
}

/**
 * 한 줄에 놓을 탭의 칸 수: 4개까지는 한 줄, 8개까지는 두 줄, 그보다 많으면 세 줄 이상.
 * 한 칸이 너무 좁아 탭 이름이 두 줄로 꺾이지 않게 최대 4칸으로 합니다
 */
export function tabColumns(count: number): number {
  if (count <= 4) return count
  if (count <= 8) return Math.ceil(count / 2)
  return Math.min(4, Math.ceil(count / 3))
}

/** 탭 컴포넌트 */
export function Tabs({ items, value, onChange, label, className }: TabsProps) {
  // 이 탭 묶음만의 고유한 접두어. 탭과 내용 칸의 id를 만들 때 써서, 화면에 탭 묶음이 여럿 있어도 id가 겹치지 않습니다
  const baseId = useId()
  // 가려진 탭의 내용은 <Activity>(React 19.2+)로 감쌉니다. mode="hidden"이면 화면에서 숨기고(display: none),
  // 상태(입력값·스크롤)는 그대로 둔 채 이펙트·상태 구독·타이머를 정리해 "쉬게" 합니다. 다시 보이면 이펙트를 다시 실행합니다.
  // 예전에는 가려진 패널들도 0.1초마다 다시 그려졌습니다(보이지도 않는데 일을 함).
  //
  // 다만 처음 보이는 탭만은 감싸지 않습니다: <Activity> 안쪽은 React가 "따로, 낮은 우선순위로" 하이드레이션합니다.
  // 그러면 첫 화면의 슬라이더가 늦게 살아나, 느린 기기에서 사용자의 첫 입력을 놓칩니다(CI의 E2E가 잡아낸 문제).
  // useState(value)로 "처음 선택된 탭"을 고정해 두는 까닭: 탭마다 감쌀지 말지가 도중에 바뀌면 React가 그 탭을 새로 만들어 상태가 사라집니다
  const [firstId] = useState(value)
  // 탭 버튼들의 DOM 요소를 담아 두는 곳. 화살표 키로 옮길 때 다음 탭에 초점을 주려면 요소가 필요합니다.
  // useRef의 값은 바뀌어도 다시 그리지 않습니다(화면에 영향이 없는 "기억용 상자")
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const tabId = (id: string) => `${baseId}-tab-${id}`
  const panelId = (id: string) => `${baseId}-panel-${id}`

  // 탭에서 키를 눌렀을 때. 화살표 키는 끝에서 반대쪽 끝으로 돌아갑니다(% 나머지 연산)
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const current = items.findIndex((item) => item.id === value)
    let next = current
    switch (event.key) {
      case 'ArrowRight':
        next = (current + 1) % items.length
        break
      case 'ArrowLeft':
        next = (current - 1 + items.length) % items.length
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = items.length - 1
        break
      // 다른 키는 손대지 않고 그대로 둠(Tab 키 등 브라우저 기본 동작이 살아 있어야 함)
      default:
        return
    }
    // 화살표·Home·End의 기본 동작(페이지 스크롤)을 막고, 탭을 바꾸고, 그 탭에 초점을 줍니다
    event.preventDefault()
    onChange(items[next].id)
    tabRefs.current[next]?.focus()
  }

  return (
    <div className={className}>
      {/* 탭 줄. 칸 수는 탭 수에 따라 계산해 style로 넣습니다(Tailwind 클래스는 미리 정해진 값만 되므로 계산한 값은 style로) */}
      <div
        role="tablist"
        aria-label={label}
        className="grid border-b border-line"
        style={{
          gridTemplateColumns: `repeat(${tabColumns(items.length)}, minmax(0, 1fr))`,
        }}
      >
        {items.map((item, index) => {
          const selected = item.id === value
          return (
            <button
              key={item.id}
              // ref에 함수를 주면 요소가 만들어질 때 그 요소를 넘겨받습니다(ref 콜백). 탭마다 자기 자리에 저장합니다
              ref={(node) => {
                tabRefs.current[index] = node
              }}
              type="button"
              role="tab"
              id={tabId(item.id)}
              // aria-selected: 낭독기에 "선택됨"을 알림. aria-controls: 이 탭이 여닫는 내용 칸의 id
              aria-selected={selected}
              aria-controls={panelId(item.id)}
              // roving tabindex: 선택된 탭만 0(Tab 키로 들어올 수 있음), 나머지는 −1(화살표로만 감)
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(item.id)}
              onKeyDown={onKeyDown}
              className={cn(
                'relative min-h-11 px-2 font-display text-sm font-semibold uppercase tracking-[0.04em] transition-colors',
                selected ? 'text-ice' : 'text-muted hover:text-ice',
              )}
            >
              {item.label}
              {/* 선택된 탭 아래의 파란 줄. 꾸밈이라 낭독기에서 숨깁니다(선택 여부는 aria-selected가 알림) */}
              <span
                aria-hidden="true"
                className={cn(
                  'absolute inset-x-2 -bottom-px h-0.5 transition-colors',
                  selected ? 'bg-accent' : 'bg-transparent',
                )}
              />
            </button>
          )
        })}
      </div>
      {/* 내용 칸들. 탭마다 하나씩 늘 있고, 선택된 것만 보입니다(hidden 속성) */}
      {items.map((item) => {
        const selected = item.id === value
        return (
          <div
            key={item.id}
            role="tabpanel"
            id={panelId(item.id)}
            aria-labelledby={tabId(item.id)}
            // tabIndex={0}: 내용 칸에도 초점이 가게 함. 안에 초점 받을 요소가 없는 탭에서도 키보드 사용자가 내용으로 넘어갈 수 있습니다
            tabIndex={0}
            hidden={!selected}
            className="pt-4 focus-visible:outline-offset-4"
          >
            {item.id === firstId ? (
              item.content
            ) : (
              <Activity mode={selected ? 'visible' : 'hidden'}>
                {item.content}
              </Activity>
            )}
          </div>
        )
      })}
    </div>
  )
}
