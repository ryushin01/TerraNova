import { QueryClientProvider } from '@tanstack/react-query'
import { HeadContent, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import restFontsCss from '../styles/fonts/paperlogy-rest.css?url'
import { queryClient } from '@/shared/api'
import { useReloadOnStaleBuild } from './useReloadOnStaleBuild'
import { useRestFonts } from './useRestFonts'

export function RootDocument({ children }: { children: ReactNode }) {
  useRestFonts(restFontsCss)
  useReloadOnStaleBuild()
  return (
    <html lang="ko">
      <head>
        <HeadContent />
      </head>
      <body>
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  )
}
