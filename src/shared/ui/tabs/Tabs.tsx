import { Activity, useId, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { cn } from '@/shared/lib'

export interface TabItem {
  id: string
  label: string
  content: ReactNode
}

interface TabsProps {
  items: TabItem[]
  value: string
  onChange: (id: string) => void
  /** 탭 목록의 접근 이름 */
  label: string
  className?: string
}

/** WAI-ARIA APG 탭 패턴 (자동 활성화, 화살표·Home·End 이동, roving tabindex) */
/**
 * 한 줄에 놓을 탭 수: 4개까지는 한 줄, 8개까지는 두 줄, 그보다 많으면 세 줄 이상.
 * 한 칸이 너무 좁아 탭 이름이 줄바꿈되지 않게 최대 4칸
 */
export function tabColumns(count: number): number {
  if (count <= 4) return count
  if (count <= 8) return Math.ceil(count / 2)
  return Math.min(4, Math.ceil(count / 3))
}

export function Tabs({ items, value, onChange, label, className }: TabsProps) {
  const baseId = useId()
  // 가려진 탭은 <Activity>로 감싸 상태(입력값)는 그대로 두고 이펙트·구독·타이머를 쉬게 함.
  // 처음 보이는 탭만은 감싸지 않음: <Activity> 안쪽은 React가 따로, 낮은 우선순위로 하이드레이션해서
  // 첫 화면의 입력(슬라이더 등)이 늦게 살아남. 탭마다 감쌀지가 도중에 바뀌면 그 탭이 새로 만들어지므로 처음 값으로 고정
  const [firstId] = useState(value)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const tabId = (id: string) => `${baseId}-tab-${id}`
  const panelId = (id: string) => `${baseId}-panel-${id}`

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
      default:
        return
    }
    event.preventDefault()
    onChange(items[next].id)
    tabRefs.current[next]?.focus()
  }

  return (
    <div className={className}>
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
              ref={(node) => {
                tabRefs.current[index] = node
              }}
              type="button"
              role="tab"
              id={tabId(item.id)}
              aria-selected={selected}
              aria-controls={panelId(item.id)}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(item.id)}
              onKeyDown={onKeyDown}
              className={cn(
                'relative min-h-11 px-2 font-display text-sm font-semibold uppercase tracking-[0.04em] transition-colors',
                selected ? 'text-ice' : 'text-muted hover:text-ice',
              )}
            >
              {item.label}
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
      {items.map((item) => {
        const selected = item.id === value
        return (
          <div
            key={item.id}
            role="tabpanel"
            id={panelId(item.id)}
            aria-labelledby={tabId(item.id)}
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
