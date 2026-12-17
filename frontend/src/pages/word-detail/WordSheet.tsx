import { Link } from 'react-router'
import { SpeakButton } from '../../components/SpeakButton.tsx'
import { partOfSpeechLabel } from '../../components/word-form/partOfSpeech.ts'
import { paths } from '../../routes.ts'
import { splitAtFocus } from '../../types/focus.ts'
import { TOPIC_TONES, type Topic } from '../../types/topic.ts'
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
  /** The word's topic, when it has one and the topics have loaded. */
  topic?: Topic
}

/**
 * One word written large on a notebook sheet: when it was added, the term with how it is said
 * and its part of speech, its meaning, the example sentence, the learner's own notes and the
 * tags. Each tag links to the word's topic filtered by that tag.
 */
export function WordSheet({ word, topic }: WordSheetProps) {
  const added = formatDate(word.createdAt)
  // The key words of a phrase, highlighted in the term: what its review gaps ask for.
  const keyWords = word.focus ? splitAtFocus(word.term, word.focus) : null
  const showKeyWords = keyWords !== null && keyWords.focus !== word.term.trim()
  // Tags filter the list this word lives in: its topic, or the words without one.
  const listPath = word.topicId ? paths.topic(word.topicId) : paths.unsorted

  return (
    <article>
      <Sheet>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          {topic && (
            <Link
              to={paths.topic(topic.id)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full text-sm font-medium text-ink-soft transition-colors duration-200 hover:text-grape focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
            >
              <span
                aria-hidden
                className={`size-3 rounded-full ${TOPIC_TONES[topic.color]} ring-1 ring-ink/15`}
              />
              <span className="sr-only">Topic: </span>
              {topic.name}
            </Link>
          )}
          {added && (
            <p className="ml-auto text-sm text-ink-soft">
              Added <time dateTime={word.createdAt}>{added}</time>
            </p>
          )}
        </div>

        {/* `wrap-anywhere` lets a long term with no spaces break instead of leaving the sheet. */}
        <div className="mt-2 flex items-start gap-2">
          <h1 className="min-w-0 font-display text-3xl leading-tight tracking-tight wrap-anywhere md:text-4xl">
            {showKeyWords ? (
              <>
                {keyWords.before}
                <mark className="rounded-md bg-butter px-1 text-inherit underline decoration-grape/60 decoration-2 underline-offset-[6px]">
                  {keyWords.focus}
                </mark>
                {keyWords.after}
              </>
            ) : (
              word.term
            )}
          </h1>
          {/* Hear the word, at normal speed or slowly. Hidden where the browser cannot speak. */}
          <SpeakButton text={word.term} size="md" withSlow className="md:mt-0.5" />
        </div>

        {(word.ipa || word.partOfSpeech || showKeyWords) && (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {word.partOfSpeech && (
              <span className="rounded-full bg-lilac/60 px-2.5 py-0.5 text-sm font-medium text-grape">
                <span className="sr-only">Part of speech: </span>
                {partOfSpeechLabel(word.partOfSpeech)}
              </span>
            )}
            {word.ipa && (
              <span className="text-lg wrap-anywhere text-ink-soft">
                <span className="sr-only">Pronunciation: </span>
                {word.ipa}
              </span>
            )}
            {showKeyWords && (
              <span className="text-sm text-ink-soft">
                Key words: <strong className="font-medium text-ink">{keyWords.focus}</strong>
              </span>
            )}
          </p>
        )}

        {/* `whitespace-pre-line` keeps the line breaks the user typed. */}
        <p className="mt-4 leading-relaxed wrap-anywhere whitespace-pre-line md:text-lg">
          {word.meaning}
        </p>

        {word.example && (
          <p className="mt-3 leading-relaxed wrap-anywhere whitespace-pre-line text-grape md:text-lg">
            {word.example}
          </p>
        )}

        {word.notes && (
          <section aria-labelledby="word-notes" className="mt-6 rounded-2xl bg-butter/45 px-4 py-3">
            <h2
              id="word-notes"
              className="text-xs font-medium tracking-wider text-ink/60 uppercase"
            >
              Notes
            </h2>
            <p className="mt-1 leading-relaxed wrap-anywhere whitespace-pre-line">{word.notes}</p>
          </section>
        )}

        {word.tags.length > 0 && (
          <ul aria-label="Tags" className="mt-7 flex flex-wrap gap-2">
            {word.tags.map((tag, index) => (
              <li key={tag} className="max-w-full">
                <Link
                  to={`${listPath}?tag=${encodeURIComponent(tag)}`}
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
