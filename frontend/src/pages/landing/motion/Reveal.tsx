import type { ReactNode } from 'react'
import { useInView } from './useInView.ts'

interface RevealProps {
  children: ReactNode
  /** Milliseconds to wait after the element comes into view. */
  delay?: number
  className?: string
}

/** Lifts its children into place the first time they scroll into view. */
export function Reveal({ children, delay = 0, className = '' }: RevealProps) {
  const [ref, inView] = useInView<HTMLDivElement>()
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-[opacity,translate] duration-600 ease-soft ${
        inView ? 'translate-y-0 opacity-100' : 'translate-y-5 opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  )
}
