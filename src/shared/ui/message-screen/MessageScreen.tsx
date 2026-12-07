// 한 가지 안내만 하는 전체 화면입니다(404, 오류). 시뮬레이터와 같은 머리말·패널 모양을 써서 같은 사이트로 느껴지게 합니다.

import type { ReactNode } from 'react'
import { PageTransition } from '../page-transition/PageTransition'

interface MessageScreenProps {
  /** 제목 위 작은 대문자 라벨 (예: 404) */
  label: string
  /** 페이지 제목 (h1) */
  title: string
  description: string
  /** 머리말의 한 줄 소개 */
  tagline: string
  /** 링크·버튼 */
  children: ReactNode
}

/** 안내 화면. children에는 링크나 버튼이 들어옵니다 */
export function MessageScreen({
  label,
  title,
  description,
  tagline,
  children,
}: MessageScreenProps) {
  return (
    // 다른 화면에서 이동해 올 때 부드럽게 겹쳐 바뀌게 감쌈(첫 방문에는 아무 일도 하지 않음)
    <PageTransition>
      <div className="flex min-h-svh flex-col bg-space text-ice">
        <header className="px-4 pt-4">
          <p className="font-display text-2xl font-semibold uppercase leading-none tracking-[-0.03em]">
            Terra<span className="text-accent">Nova</span>
          </p>
          <p className="mt-1 text-xs text-muted">{tagline}</p>
        </header>
        {/* main: 페이지의 본문 영역임을 알리는 랜드마크(낭독기 사용자가 본문으로 바로 건너뛸 수 있음) */}
        <main className="flex flex-1 items-center justify-center p-4">
          <section
            // aria-labelledby: 이 영역의 이름으로 아래 h1의 글을 씀
            aria-labelledby="message-title"
            className="grid w-full max-w-md gap-4 rounded-xs border border-line bg-panel p-6"
          >
            <p className="label-caps">{label}</p>
            {/* h1은 페이지마다 하나. break-keep은 한국어가 낱말 중간에서 줄바꿈되지 않게 합니다 */}
            <h1
              id="message-title"
              className="font-display text-2xl font-semibold tracking-[-0.02em] break-keep"
            >
              {title}
            </h1>
            <p className="text-sm leading-relaxed break-keep text-muted">
              {description}
            </p>
            <div className="flex flex-wrap gap-2">{children}</div>
          </section>
        </main>
      </div>
    </PageTransition>
  )
}
