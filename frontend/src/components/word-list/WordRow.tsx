import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { paths } from '../../routes.ts'
import { SpeakButton } from '../SpeakButton.tsx'
import type { WordMastery } from '../../types/mastery.ts'
import type { Word } from '../../types/word.ts'
import { partOfSpeechLabel, partOfSpeechShort } from '../word-form/partOfSpeech.ts'
import { MasteryDots } from './MasteryDots.tsx'

/**
 * The columns of the list on a wide screen: term, meaning, example and a narrow one for the
 * arrow. The heading line and every row use it, so they line up.
 */
export const wordColumns =
  'md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.1fr)_minmax(0,1.6fr)_1rem] md:gap-x-10 md:px-6'

/** The list that holds the rows: one white panel, a thin line between words. */
export function WordRows({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-3xl bg-white/85 shadow-[0_24px_44px_-34px_rgba(109,92,232,0.5)] ring-1 ring-ink/10">
      {/* Names for the columns, on screens wide enough to have columns. Decoration only:
          each row already reads as term, meaning, example. */}
      <div
        aria-hidden
        className={`hidden border-b border-ink/10 bg-ink/[0.03] py-2.5 text-xs font-medium tracking-wider text-ink/55 uppercase ${wordColumns}`}
      >
        <span>Word</span>
        <span>Meaning</span>
        <span>Example</span>
      </div>
      <ul className="divide-y divide-ink/[0.07]">{children}</ul>
    </div>
  )
}

interface WordRowProps {
  word: Word
  /** The word's topic, shown above the term where words from several topics are mixed. */
  topicName?: string
  /** The topic's colour as a background class, for the dot beside the topic name. */
  tone?: string
  /** How well the word is known, drawn as dots after the term. Left out, nothing is drawn. */
  mastery?: WordMastery
}

/**
 * One word as one row of three columns: the term (with its part of speech, pronunciation and tags), its
 * meaning, its example. Each part stays on one line; text too long for its column ends in "…"
 * and shows in full on the word's page. On a phone the three parts stack.
 *
 * The term is the link to the word's page, and its overlay (`after:`) stretches over the whole
 * row, so the row is clicked as one. The speaker is not inside the link (a button in a link is
 * invalid, and would be read as part of the link's name): it sits above the overlay instead.
 */
export function WordRow({ word, topicName, tone = 'bg-white', mastery }: WordRowProps) {
  return (
    <li
      className={`group relative flex flex-col gap-y-1 px-5 py-3.5 transition-colors duration-200 before:absolute before:inset-y-2.5 before:left-0 before:w-1 before:origin-center before:scale-y-0 before:rounded-r-full before:bg-grape before:transition-[scale] before:duration-200 before:ease-soft hover:bg-lilac/25 hover:before:scale-y-100 has-[a:focus-visible]:bg-lilac/25 has-[a:focus-visible]:before:scale-y-100 md:items-center md:py-4 ${wordColumns}`}
    >
      <div className="min-w-0">
        {topicName && (
          <p className="mb-0.5 flex items-center gap-1.5 text-xs font-medium tracking-wide text-ink/65 uppercase">
            <span
              aria-hidden
              className={`size-2 shrink-0 rounded-full ring-1 ring-ink/15 ${tone}`}
            />
            <span className="truncate">{topicName}</span>
          </p>
        )}
        <div className="flex min-w-0 items-center gap-1">
          <h2 className="truncate font-display text-lg leading-snug tracking-tight">
            <Link
              to={paths.word(word.id)}
              className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-grape"
            >
              {word.term}
            </Link>
          </h2>
          {word.partOfSpeech && (
            <span className="shrink-0 pl-0.5 text-xs text-ink-soft italic">
              <span aria-hidden>{partOfSpeechShort(word.partOfSpeech)}</span>
              <span className="sr-only">{partOfSpeechLabel(word.partOfSpeech)}</span>
            </span>
          )}
          {word.ipa && (
            <span className="min-w-0 truncate pl-0.5 text-sm text-ink-soft">
              <span className="sr-only">Pronunciation: </span>
              {word.ipa}
            </span>
          )}
          {/* Hears the word without leaving the list: above the link's overlay, so the
              click is its own. */}
          <SpeakButton text={word.term} className="relative z-10 -my-1" />
          {/* Above the overlay too, so its tooltip ("Familiar — due in 4 days") shows. */}
          {mastery && <MasteryDots mastery={mastery} className="relative z-10 -my-2" />}
        </div>
        {word.tags.length > 0 && (
          // One line of tags: those that do not fit are cut off, not wrapped.
          <ul className="mt-1 flex gap-1.5 overflow-hidden">
            {word.tags.map((tag) => (
              <li
                key={tag}
                className="shrink-0 rounded-full bg-ink/5 px-2.5 py-0.5 text-xs text-ink-soft"
              >
                #{tag}
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="min-w-0 truncate text-[0.95rem] text-ink/85">{word.meaning}</p>

      {/* The example has a column of its own. A word without one leaves it empty, so the
          columns still line up from one row to the next. It is in handwriting, like every
          example in the notebook. */}
      <p className="min-w-0 truncate font-hand text-[1.35rem] leading-snug text-grape">
        {word.example}
      </p>

      <svg
        aria-hidden
        viewBox="0 0 16 16"
        className="hidden size-4 fill-none stroke-current stroke-[1.75] text-ink/25 transition-[translate,color] duration-200 group-hover:translate-x-0.5 group-hover:text-grape md:block"
      >
        <path d="M6 3.5 10.5 8 6 12.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </li>
  )
}
