import { useState } from 'react'
import { confusionsApi } from '../../api/confusions.ts'
import { useLoad } from '../../api/useLoad.ts'
import { primaryButton } from '../../components/styles.ts'
import { FailedState } from '../../components/word-list/States.tsx'
import type { WordComparison } from '../../types/confusion.ts'
import type { Word } from '../../types/word.ts'
import { PairPractice } from './PairPractice.tsx'

interface PairDialogProps {
  /** The two words, the one missed more often first. */
  pair: [Word, Word]
  onClose: () => void
}

/**
 * The inside of the pop-up for two words the learner mixes up: Penny's card (what tells them
 * apart, one example each), then, on request, a short practice on just these two. The card
 * is written the first time it is opened, which takes a few seconds, and kept by the server.
 */
export function PairDialog({ pair, onClose }: PairDialogProps) {
  const [first, second] = pair
  const {
    data: card,
    error,
    reload,
  } = useLoad(`compare:${first.id}|${second.id}`, () =>
    confusionsApi.compare([first.id, second.id]),
  )
  const [practising, setPractising] = useState(false)

  let body
  if (error) {
    body = (
      <FailedState title="Penny’s card did not load" message={error.message} onRetry={reload} />
    )
  } else if (!card) {
    body = (
      <>
        <p role="status" className="text-ink-soft">
          Penny is comparing the two words…
        </p>
        <div aria-hidden className="mt-4 flex flex-col gap-3">
          <div className="h-16 animate-pulse rounded-2xl bg-ink/5" />
          <div className="h-12 animate-pulse rounded-2xl bg-ink/5" />
          <div className="h-12 animate-pulse rounded-2xl bg-ink/5" />
        </div>
      </>
    )
  } else if (practising) {
    body = <PairPractice card={card} pair={pair} onDone={() => setPractising(false)} />
  } else {
    body = <Card card={card} pair={pair} onPractice={() => setPractising(true)} />
  }

  return (
    <div className="rounded-3xl bg-white shadow-[0_20px_50px_-24px_rgba(50,44,82,0.45)] ring-1 ring-ink/10">
      <header className="flex items-center justify-between gap-4 pt-4 pr-4 pl-6">
        <h2
          id="pair-dialog-title"
          className="font-display text-xl tracking-[-0.01em] wrap-anywhere"
        >
          {first.term} or {second.term}?
        </h2>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="relative grid size-9 shrink-0 place-items-center rounded-full text-ink-soft transition-colors duration-200 before:absolute before:-inset-1 hover:bg-ink/5 hover:text-ink focus-visible:outline-2 focus-visible:outline-grape"
        >
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            className="size-4 fill-none stroke-current stroke-[1.75]"
          >
            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      <div className="px-6 pt-3 pb-6">{body}</div>
    </div>
  )
}

/** Penny's explanation and the two example sentences, each word marked in its sentence. */
function Card({
  card,
  pair,
  onPractice,
}: {
  card: WordComparison
  pair: [Word, Word]
  onPractice: () => void
}) {
  return (
    <>
      <p className="font-hand text-xl leading-none text-grape">Penny says</p>
      <p className="mt-2 leading-relaxed whitespace-pre-line">{card.explanation}</p>
      <ul aria-label="Examples" className="mt-5 flex flex-col gap-3">
        {card.examples.map((example) => {
          const word = pair.find((one) => one.id === example.wordId)
          return (
            <li key={example.wordId} className="rounded-2xl bg-lilac/30 px-4 py-3">
              <p className="text-sm font-medium text-ink-soft">{word?.term}</p>
              <p className="mt-1 leading-snug wrap-anywhere">
                <Marked sentence={example.sentence} word={example.answer} />
              </p>
            </li>
          )
        })}
      </ul>
      <button type="button" onClick={onPractice} className={`${primaryButton} mt-6 min-h-11`}>
        Practice this pair
      </button>
    </>
  )
}

/** `sentence` with each place `word` stands in bold, ignoring case. */
function Marked({ sentence, word }: { sentence: string; word: string }) {
  const pattern = new RegExp(`(${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'giu')
  return sentence.split(pattern).map((part, index) =>
    // Odd places are the word itself (the split keeps what it splits at).
    index % 2 === 1 ? (
      <strong key={index} className="font-semibold text-grape">
        {part}
      </strong>
    ) : (
      <span key={index}>{part}</span>
    ),
  )
}
