import { Link } from 'react-router'
import { NotePaper } from '../../components/NotePaper.tsx'
import { countLabel } from '../../components/word-list/filters.ts'
import { paths } from '../../routes.ts'
import type { LibraryListing } from '../../types/library.ts'
import { TOPIC_TONES } from '../../types/topic.ts'
import { sharedByLabel } from './byline.ts'

/**
 * One shared topic on the library's shelf: the same coloured sheet as a topic in the
 * notebook, with what it is about, a taste of its words and who shared it. A link.
 *
 * Every card has the same three parts in the same places (title, body, footer line), so a
 * row of cards lines up whatever each one holds.
 */
export function LibraryCard({ topic }: { topic: LibraryListing }) {
  return (
    <Link
      to={paths.libraryTopic(topic.id)}
      className="group block h-full rounded-3xl shadow-[0_24px_44px_-28px_rgba(109,92,232,0.5)] transition-[translate,box-shadow] duration-200 ease-soft hover:-translate-y-1 hover:shadow-[0_28px_48px_-26px_rgba(109,92,232,0.65)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
    >
      <NotePaper
        tone={TOPIC_TONES[topic.color]}
        className="h-full pt-5 pr-5 pb-4 *:flex *:h-full *:min-h-44 *:flex-col sm:*:min-h-48"
      >
        <h2 className="line-clamp-2 font-display text-[1.65rem] leading-tight tracking-tight wrap-anywhere">
          {topic.name}
        </h2>
        <p className="mt-1 text-sm text-ink/70">{countLabel(topic.wordCount)}</p>

        {topic.description && (
          <p className="mt-3 line-clamp-2 text-[0.95rem] leading-snug wrap-anywhere text-ink/85">
            {topic.description}
          </p>
        )}

        {/* A few of the newest words, in handwriting like every example in the notebook. */}
        <p className="mt-auto line-clamp-1 pt-4 font-hand text-[1.35rem] leading-snug wrap-anywhere text-ink/75">
          {topic.preview.length > 0 ? topic.preview.join(' · ') : 'No words right now'}
        </p>

        <div className="mt-3 flex items-center justify-between gap-3 border-t border-ink/10 pt-3">
          <p className="min-w-0 truncate text-sm text-ink/70">{sharedByLabel(topic.sharedBy)}</p>
          <span
            aria-hidden
            className="grid size-8 shrink-0 place-items-center rounded-full bg-white/70 text-ink-soft transition-[translate,color] duration-200 ease-soft group-hover:translate-x-0.5 group-hover:text-grape"
          >
            <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-current stroke-[1.75]">
              <path d="M3 8h10M9 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </div>
      </NotePaper>
    </Link>
  )
}
