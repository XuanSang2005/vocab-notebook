import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { NotePaper } from '../../components/NotePaper.tsx'
import { tagChip } from '../../components/styles.ts'
import { paths } from '../../routes.ts'
import type { Word } from '../../types/word.ts'

/** The paper colours a card can have. Written out in full so Tailwind finds the class names. */
const TONES = ['bg-peach', 'bg-butter', 'bg-mint', 'bg-sky', 'bg-lilac', 'bg-rose']

/**
 * Picks the card colour for a word. It is worked out from the first tag (so words that share
 * a main tag look alike), or from the id when there are no tags. The same word therefore
 * gets the same colour on every visit.
 */
function toneFor(word: Word): string {
  const seed = word.tags[0] ?? word.id
  // A small string hash: mix every character into one number, then pick a colour with it.
  let hash = 0
  for (const character of seed) {
    hash = (hash * 31 + character.charCodeAt(0)) % 1_000_003
  }
  return TONES[hash % TONES.length]
}

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** "5 Mar 2026". Empty when the timestamp cannot be read, so a bad value never breaks the page. */
function formatDate(isoTimestamp: string): string {
  const date = new Date(isoTimestamp)
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date)
}

/** One word in the list: a sheet of note paper that is, as a whole, a link to the word's page. */
export function WordCard({ word }: { word: Word }) {
  const addedOn = formatDate(word.createdAt)

  return (
    <Link
      to={paths.word(word.id)}
      className="block h-full rounded-3xl shadow-[0_24px_44px_-28px_rgba(109,92,232,0.5)] transition-[translate,box-shadow] duration-200 ease-soft hover:-translate-y-1 hover:shadow-[0_28px_48px_-26px_rgba(109,92,232,0.65)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
    >
      {/* `*:flex *:flex-col *:h-full` stretches the paper's content so the footer sits at the bottom. */}
      <NotePaper tone={toneFor(word)} className="h-full py-5 pr-5 *:flex *:h-full *:flex-col">
        {/* Long text wraps anywhere and is cut after a few lines; the word's page shows it all. */}
        <h2 className="line-clamp-2 font-display text-2xl leading-tight tracking-tight wrap-anywhere">
          {word.term}
        </h2>
        <p className="mt-2 line-clamp-3 leading-snug wrap-anywhere">{word.meaning}</p>
        {word.example && (
          <p className="mt-2 line-clamp-2 font-hand text-2xl leading-tight wrap-anywhere text-grape">
            {word.example}
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-2 pt-4">
          {word.tags.length > 0 && (
            <ul className="flex min-w-0 flex-wrap gap-1.5">
              {word.tags.map((tag) => (
                <li key={tag} className={`${tagChip} max-w-full truncate`}>
                  #{tag}
                </li>
              ))}
            </ul>
          )}
          {addedOn !== '' && (
            <time
              dateTime={word.createdAt}
              className="ml-auto text-sm whitespace-nowrap text-ink/75"
            >
              {addedOn}
            </time>
          )}
        </div>
      </NotePaper>
    </Link>
  )
}

/**
 * The list that holds the cards: one column on a phone, two from `sm`, three from `lg`.
 * Give it one `<li>` per card.
 */
export function WordGrid({ children }: { children: ReactNode }) {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">{children}</ul>
  )
}
