import type { ReactNode } from 'react'
import { NotePaper } from '../../components/NotePaper.tsx'

interface SheetProps {
  children: ReactNode
}

/**
 * The large notebook sheet this page is drawn on. The word, the loading skeleton and the
 * messages all use it, so the page keeps its shape while its content changes.
 */
export function Sheet({ children }: SheetProps) {
  return (
    <NotePaper
      size="page"
      className="min-h-72 py-8 pr-5 shadow-[0_40px_80px_-50px_rgba(109,92,232,0.55)] ring-1 ring-ink/5 sm:pr-8 md:py-11 md:pr-12"
    >
      {children}
    </NotePaper>
  )
}
