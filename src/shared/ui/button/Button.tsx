// 공용 버튼입니다. 모양(variant)과 크기(size)만 고르면 어디서나 같은 버튼이 나옵니다.
// shared/ui에는 특정 화면을 모르는 "범용 부품"만 둡니다(FSD 규칙).

import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/shared/lib'

/** 버튼 모양: primary(가장 중요한 동작, 파란 바탕) · ghost(보통, 테두리만) · danger(되돌리기 어려운 동작, 주황) */
type Variant = 'primary' | 'ghost' | 'danger'
type Size = 'md' | 'sm'

/** ButtonHTMLAttributes를 extends(물려받기)해서 onClick, disabled, aria-label 같은 원래 button 속성을 모두 받을 수 있습니다 */
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  /** 앞쪽 작은 사각 표시 (아이콘 버튼은 끔) */
  indicator?: boolean
}

/**
 * 모양별 Tailwind 클래스. Record<Variant, string>이라 모양을 하나 추가하고 여기를 빠뜨리면 타입 오류가 납니다.
 * hover:(마우스를 올렸을 때), disabled:(비활성일 때)처럼 앞에 붙는 말은 "그 상태일 때만 적용"이라는 뜻입니다.
 */
const variants: Record<Variant, string> = {
  primary:
    'bg-accent text-black hover:bg-accent-strong disabled:bg-steel disabled:text-muted',
  ghost:
    'border border-line-strong text-ice hover:border-ice hover:text-accent disabled:text-muted disabled:border-line',
  danger:
    'bg-warn text-black hover:brightness-110 disabled:bg-steel disabled:text-muted',
}

/**
 * 버튼 모양의 클래스 문자열을 만듭니다. 함수로 뺀 까닭: 버튼처럼 보여야 하는 링크(<a>)에도 같은 모양을 입히려고.
 * 링크를 버튼 태그로 만들면 안 됩니다(이동은 <a>, 동작은 <button>이 접근성 규칙).
 * `= {}`는 인자를 아예 안 넘겨도 되게 하는 기본값입니다.
 */
export function buttonClasses({
  variant = 'ghost',
  size = 'md',
  className,
}: { variant?: Variant; size?: Size; className?: string } = {}) {
  return cn(
    // group: 자식이 "부모에 마우스가 올라왔을 때"(group-hover:)를 알 수 있게 하는 표시
    'group inline-flex items-center justify-center gap-2 rounded-xs font-display font-semibold uppercase tracking-[0.04em] transition-colors disabled:cursor-not-allowed',
    // min-h-11은 44px: 손가락으로 누르기 쉬운 최소 크기(접근성 권장). sm은 36px
    size === 'md' ? 'min-h-11 px-4 text-sm' : 'min-h-9 px-3 text-xs',
    variants[variant],
    className,
  )
}

/** 버튼 글자 앞의 작은 사각형. 꾸밈이라 화면 낭독기가 읽지 않게 aria-hidden을 줍니다 */
export function ButtonIndicator({ variant = 'ghost' }: { variant?: Variant }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'size-1.5 shrink-0 transition-colors',
        variant === 'ghost' ? 'bg-muted group-hover:bg-accent' : 'bg-black/70',
      )}
    />
  )
}

/**
 * 대문자 글자와 작은 사각 표시가 있는 각진 버튼.
 * {...props}는 "나머지 속성을 그대로 button에 넘김"(전개 연산자)이고, type 기본값을 'button'으로 둔 까닭은
 * form 안의 button은 기본이 submit이라 눌렀을 때 뜻하지 않게 폼이 제출되기 때문입니다.
 */
export function Button({
  variant = 'ghost',
  size = 'md',
  indicator = true,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, className })}
      {...props}
    >
      {/* indicator가 false면 아무것도 그리지 않음(null). 아이콘만 있는 버튼에서 끕니다 */}
      {indicator ? <ButtonIndicator variant={variant} /> : null}
      {children}
    </button>
  )
}
