import { useState } from 'react'
import { confusionsApi } from '../../api/confusions.ts'
import { useLoad } from '../../api/useLoad.ts'
import { Modal } from '../../components/Modal.tsx'
import { CONFUSION_LIMITS, type ConfusablePair } from '../../types/confusion.ts'
import { timeAgo } from '../../types/review.ts'
import { PairDialog } from './PairDialog.tsx'

/**
 * "Words you mix up", on the Missed words page: the pairs of the learner's words they picked
 * one for the other at least twice in the last 30 days (GET /api/reviews/confusions). Each
 * opens Penny's card telling the two apart, with a short practice on just that pair.
 *
 * Shown only when there is a pair: while loading, when there is none, and when the list
 * cannot load, the page simply has the missed words. It is a hint, never in the way.
 */
export function ConfusionsSection() {
  const { data: pairs } = useLoad('confusions', () =>
    confusionsApi.list(CONFUSION_LIMITS.daysDefault),
  )
  const [open, setOpen] = useState<ConfusablePair | null>(null)

  if (!pairs || pairs.length === 0) return null

  return (
    <section
      aria-labelledby="confusions-title"
      className="rounded-[1.75rem] bg-white/85 p-5 shadow-[0_18px_40px_-32px_rgba(50,44,82,0.45)] ring-1 ring-ink/10 sm:p-7"
    >
      <h2 id="confusions-title" className="font-display text-xl tracking-tight">
        Words you mix up
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        You picked one for the other at least {CONFUSION_LIMITS.minTimes} times in the last{' '}
        {CONFUSION_LIMITS.daysDefault} days. Penny can tell them apart for you.
      </p>
      <ul className="mt-4 flex flex-col gap-2.5">
        {pairs.map((pair) => {
          const [first, second] = pair.words
          return (
            <li key={`${first.id}|${second.id}`}>
              <button
                type="button"
                aria-label={`${first.term} and ${second.term}, mixed up ${pair.times} times`}
                onClick={() => setOpen(pair)}
                className="group -mx-3 flex min-h-11 w-[calc(100%+1.5rem)] flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-2xl px-3 py-2.5 text-left transition-colors duration-200 hover:bg-lilac/40 focus-visible:outline-2 focus-visible:outline-grape"
              >
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 font-medium group-hover:text-grape">
                  <span className="wrap-anywhere">{first.term}</span>
                  <span aria-hidden className="text-ink-soft">
                    ⇄
                  </span>
                  <span className="wrap-anywhere">{second.term}</span>
                </span>
                <span className="rounded-full bg-rose/70 px-2.5 py-1 text-xs whitespace-nowrap text-blush-deep">
                  mixed up {pair.times} times · {timeAgo(pair.lastConfusedAt)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <Modal
        open={open !== null}
        onClose={() => setOpen(null)}
        labelledBy="pair-dialog-title"
        width="max-w-[34rem]"
      >
        {open && (
          <PairDialog
            key={`${open.words[0].id}|${open.words[1].id}`}
            pair={open.words}
            onClose={() => setOpen(null)}
          />
        )}
      </Modal>
    </section>
  )
}
