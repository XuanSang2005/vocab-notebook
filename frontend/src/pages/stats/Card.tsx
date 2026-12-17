import type { ReactNode } from 'react'

/** A white card with a title (and an optional thing on its right), holding one chart or list. */
export function Card({
  title,
  titleId,
  aside,
  className = '',
  order = 0,
  children,
}: {
  title: string
  titleId: string
  aside?: ReactNode
  className?: string
  /** Its place in the page: each card fades up a little after the one before it. */
  order?: number
  children: ReactNode
}) {
  return (
    <section
      aria-labelledby={titleId}
      style={{ animationDelay: `${order * 70}ms` }}
      className={`flex flex-col rounded-[1.75rem] bg-white/85 p-5 shadow-[0_18px_40px_-32px_rgba(50,44,82,0.45)] ring-1 ring-ink/10 motion-safe:animate-fade-up sm:p-7 ${className}`}
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={titleId} className="font-display text-xl tracking-tight">
          {title}
        </h2>
        {aside}
      </div>
      <div className="flex-1">{children}</div>
    </section>
  )
}

/** One total under the calendar: the number, and its name under it. */
export function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse px-3 first:pl-0 last:pr-0 sm:px-5">
      <dt className="text-xs text-ink-soft sm:text-sm">{label}</dt>
      <dd className="text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{value}</dd>
    </div>
  )
}
