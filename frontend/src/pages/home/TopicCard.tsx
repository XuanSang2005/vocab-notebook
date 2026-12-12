import { Link } from 'react-router'
import { NotePaper } from '../../components/NotePaper.tsx'
import { countLabel } from '../../components/word-list/filters.ts'

interface TopicCardProps {
  /** Where the card leads: the topic's page. */
  to: string
  name: string
  /** Paper colour, as a background class. */
  tone: string
  wordCount: number
  /** A few of the topic's newest terms, as a taste of what is inside. */
  preview: string[]
}

/** One topic on the shelf: a coloured sheet with its name, size and newest words. A link. */
export function TopicCard({ to, name, tone, wordCount, preview }: TopicCardProps) {
  return (
    <Link
      to={to}
      className="group block h-full rounded-3xl shadow-[0_24px_44px_-28px_rgba(109,92,232,0.5)] transition-[translate,box-shadow] duration-200 ease-soft hover:-translate-y-1 hover:shadow-[0_28px_48px_-26px_rgba(109,92,232,0.65)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
    >
      <NotePaper
        tone={tone}
        className="h-full py-5 pr-5 *:flex *:h-full *:min-h-24 *:flex-col sm:*:min-h-36"
      >
        <h2 className="line-clamp-2 font-display text-[1.65rem] leading-tight tracking-tight wrap-anywhere">
          {name}
        </h2>
        <p className="mt-1 text-sm text-ink/70">{countLabel(wordCount)}</p>

        {/* The newest words, in the order they were added. */}
        <p className="mt-auto line-clamp-2 pt-4 pr-10 text-[0.95rem] leading-snug wrap-anywhere text-ink/80">
          {preview.length > 0 ? preview.join(' · ') : 'No words yet'}
        </p>

        <span
          aria-hidden
          className="absolute right-0 bottom-0 grid size-8 place-items-center rounded-full bg-white/70 text-ink-soft transition-[translate,color] duration-200 ease-soft group-hover:translate-x-0.5 group-hover:text-grape"
        >
          <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-current stroke-[1.75]">
            <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </NotePaper>
    </Link>
  )
}
