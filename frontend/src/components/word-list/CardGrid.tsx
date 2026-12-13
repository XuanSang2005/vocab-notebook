import type { ReactNode } from 'react'

/**
 * A grid of cards: one column on a phone, two from `sm`, three from `lg`, four from `xl`.
 * Give it one `<li>` per card.
 */
export function CardGrid({ children }: { children: ReactNode }) {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
      {children}
    </ul>
  )
}
