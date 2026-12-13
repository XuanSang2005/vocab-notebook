import type { ReactNode } from 'react'

interface NotePaperProps {
  children: ReactNode
  /** Paper colour, as a background class. */
  tone?: string
  /** `page` is the large sheet; `slip` is a small card. */
  size?: 'page' | 'slip'
  className?: string
}

/**
 * A sheet from the notebook: dotted paper, a margin line and three punched holes.
 * Every word entry on the landing page is drawn on one, so they all read as the same object.
 */
export function NotePaper({
  children,
  tone = 'bg-white',
  size = 'slip',
  className = '',
}: NotePaperProps) {
  const page = size === 'page'
  return (
    <div
      className={`relative overflow-hidden ${page ? 'rounded-[2rem] pl-14 md:pl-16' : 'rounded-3xl pl-8 sm:pl-10'} ${tone} ${className}`}
    >
      <div
        aria-hidden
        className={`absolute inset-0 bg-[radial-gradient(circle,rgba(109,92,232,0.16)_1px,transparent_1.5px)] ${page ? 'bg-[size:22px_22px]' : 'bg-[size:16px_16px]'}`}
      />
      <div
        aria-hidden
        className={`absolute inset-y-0 w-px ${tone === 'bg-white' ? 'bg-blush/35' : 'bg-white/90'} ${page ? 'left-10 md:left-11' : 'left-5 sm:left-7'}`}
      />
      <div
        aria-hidden
        className={`absolute inset-y-0 flex flex-col justify-around ${page ? 'left-3.5 py-10' : 'left-1.5 py-5 sm:left-2.5'}`}
      >
        {[0, 1, 2].map((hole) => (
          <span
            key={hole}
            className={`rounded-full bg-paper shadow-[inset_0_1px_2px_rgba(50,44,82,0.28)] ${page ? 'size-3' : 'size-2'}`}
          />
        ))}
      </div>
      <div className="relative">{children}</div>
    </div>
  )
}
