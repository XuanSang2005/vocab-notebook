import { Link } from 'react-router'
import { paths } from '../../routes.ts'
import type { Word } from '../../types/word.ts'
import { Sheet } from './Sheet.tsx'

/** Pastel colours for the tags, used in turn. */
const TAG_TONES = ['bg-mint', 'bg-sky', 'bg-butter', 'bg-rose', 'bg-lilac', 'bg-peach']

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** Turns an ISO timestamp into a date such as "12 Dec 2026". Null when it cannot be read. */
function formatDate(iso: string): string | null {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return dateFormat.format(date)
}

interface WordSheetProps {
  word: Word
}

/**
 * One word written large on a notebook sheet: when it was added, the term, its meaning,
 * the example sentence and the tags. Each tag links to the notebook filtered by that tag.
 */
export function WordSheet({ word }: WordSheetProps) {
  const added = formatDate(word.createdAt)

  return (
    <article>
      <Sheet>
        {added && (
          <p className="text-right font-hand text-xl text-ink-soft">
            Added <time dateTime={word.createdAt}>{added}</time>
          </p>
        )}

        {/* `wrap-anywhere` lets a long term with no spaces break instead of leaving the sheet. */}
        <h1 className="mt-2 font-display text-[clamp(2.5rem,9vw,4.5rem)] leading-[1.05] font-[380] tracking-[-0.03em] wrap-anywhere">
          {word.term}
        </h1>

        {/* `whitespace-pre-line` keeps the line breaks the user typed. */}
        <p className="mt-5 text-lg leading-relaxed wrap-anywhere whitespace-pre-line md:mt-6 md:text-xl">
          {word.meaning}
        </p>

        {word.example && (
          <p className="mt-5 font-hand text-2xl leading-tight wrap-anywhere whitespace-pre-line text-grape md:text-3xl">
            {word.example}
          </p>
        )}

        {word.tags.length > 0 && (
          <ul aria-label="Tags" className="mt-7 flex flex-wrap gap-2">
            {word.tags.map((tag, index) => (
              <li key={tag} className="max-w-full">
                <Link
                  to={`${paths.notebook}?tag=${encodeURIComponent(tag)}`}
                  className={`inline-flex min-h-11 max-w-full items-center rounded-full px-4 text-sm wrap-anywhere text-ink transition-shadow duration-200 hover:ring-2 hover:ring-grape/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape ${TAG_TONES[index % TAG_TONES.length]}`}
                >
                  #{tag}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </article>
  )
}
