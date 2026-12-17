import type { ReactNode } from 'react'

/**
 * The pad the full word form sits on: two more sheets underneath it, so the page reads as the
 * top of a pad of paper.
 */
export function SheetPad({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      <div
        aria-hidden
        className="absolute inset-0 translate-y-3 rotate-[1.2deg] rounded-[2rem] bg-white/60 ring-1 ring-ink/5"
      />
      <div
        aria-hidden
        className="absolute inset-0 translate-y-1.5 -rotate-[0.8deg] rounded-[2rem] bg-white/80 ring-1 ring-ink/5"
      />
      {children}
    </div>
  )
}

/**
 * What is printed and written on the sheet behind the fields: dots, a margin line, three
 * punched holes, and the date in the corner. Hidden from screen readers.
 */
export function SheetMarks({ dateLabel }: { dateLabel: string }) {
  return (
    <>
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(circle,rgba(109,92,232,0.14)_1px,transparent_1.5px)] bg-[size:22px_22px]"
      />
      <div aria-hidden className="absolute inset-y-0 left-10 w-px bg-blush/35 md:left-50" />
      <div
        aria-hidden
        className="absolute inset-y-0 left-3.5 flex flex-col justify-around py-16 md:left-5"
      >
        {[0, 1, 2].map((hole) => (
          <span
            key={hole}
            className="size-3.5 rounded-full bg-paper shadow-[inset_0_1px_2px_rgba(50,44,82,0.28)]"
          />
        ))}
      </div>

      <p aria-hidden className="absolute top-5 right-7 font-hand text-xl text-ink-soft md:right-10">
        {dateLabel}
      </p>
    </>
  )
}
