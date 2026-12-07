// 동작의 결과를 알리는 글 한 줄입니다(예: "방조제를 지었습니다", "예산이 부족합니다").

import { cn } from '@/shared/lib'

interface StatusMessageProps {
  message: string
  tone?: 'info' | 'error'
  className?: string
}

/**
 * role="status"인 영역은 안의 글이 바뀌면 화면 낭독기가 저절로 읽어 줍니다(화면 전환 없이 바뀌는 안내에 꼭 필요).
 * 중요: 이 요소는 글이 없을 때도 늘 DOM에 있어야 합니다. 글과 함께 요소를 새로 만들면 낭독기가 변화를 놓칩니다.
 */
export function StatusMessage({
  message,
  tone = 'info',
  className,
}: StatusMessageProps) {
  return (
    <p
      role="status"
      className={cn(
        // min-h-5: 글이 비어 있어도 한 줄 높이를 차지해, 글이 나타날 때 아래 내용이 밀리지 않게 함
        'min-h-5 text-sm leading-relaxed',
        // 오류는 색(주황)뿐 아니라 글 내용으로도 알립니다(색만으로 정보를 전하지 않는 것이 접근성 규칙)
        tone === 'error' ? 'text-warn' : 'text-ice',
        className,
      )}
    >
      {message}
    </p>
  )
}
