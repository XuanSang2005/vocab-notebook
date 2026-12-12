import { NotePaper } from '../../components/NotePaper.tsx'
import { tagTone } from './tags.ts'

interface WordPreviewProps {
  /** The text fields, already trimmed. An empty string shows a placeholder. */
  term: string
  meaning: string
  example: string
  tags: string[]
  /** The day written in the corner of the page: today for a new word, else the day it was added. */
  date: Date
}

/** The faint text that stands in for a field that is still empty. */
const placeholder = 'text-ink-soft/45'

/** Writes a date as "12 Dec". */
const dayAndMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

/**
 * The entry drawn on a notebook page as it will look once saved. It updates while the user types.
 *
 * It is hidden from screen readers (`aria-hidden`) because it only repeats what is in the form
 * fields; without that, the same text would be read twice.
 */
export function WordPreview({ term, meaning, example, tags, date }: WordPreviewProps) {
  return (
    <div aria-hidden="true" data-testid="word-preview">
      <p className="mb-2 ml-2 -rotate-2 font-hand text-2xl text-grape">how it will look</p>

      <div className="relative">
        {/* A second sheet peeking out from behind, as on the landing page. */}
        <div className="absolute inset-0 translate-x-1.5 translate-y-2 rotate-1 rounded-[2rem] bg-white/55 ring-1 ring-white" />

        <NotePaper
          size="page"
          className="pt-11 pr-5 pb-8 shadow-[0_40px_70px_-45px_rgba(109,92,232,0.5)] ring-1 ring-ink/5 sm:pr-7"
        >
          <p className="absolute -top-8 right-0 font-hand text-xl text-ink-soft">
            {dayAndMonth.format(date)}
          </p>

          {/* A long phrase gets smaller type so it does not fill the whole page. */}
          <p
            className={`font-display leading-none tracking-[-0.03em] break-words ${term.length > 16 ? 'text-3xl' : 'text-5xl'}`}
          >
            {term || <span className={placeholder}>new word</span>}
          </p>

          <p className="mt-5 text-lg leading-snug break-words whitespace-pre-line">
            {meaning || <span className={placeholder}>what it means</span>}
          </p>

          <p className="mt-4 font-hand text-[1.75rem] leading-tight break-words whitespace-pre-line text-grape">
            {example || <span className={placeholder}>a sentence with it</span>}
          </p>

          {tags.length > 0 ? (
            <ul className="mt-5 flex flex-wrap gap-2">
              {tags.map((tag, index) => (
                <li
                  key={tag}
                  className={`max-w-full truncate rounded-full px-3 py-1 text-sm ${tagTone(index)}`}
                >
                  #{tag}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-5">
              <span className="inline-block rounded-full border border-dashed border-ink/25 px-3 py-1 text-sm text-ink-soft/60">
                #tags
              </span>
            </p>
          )}
        </NotePaper>
      </div>
    </div>
  )
}
