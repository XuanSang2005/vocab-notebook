interface ProgressProps {
  /** Which words are being tested, for example "12 words in Travel". */
  intro: string
  /** How many words have been answered correctly. */
  done: number
  /** How many words the review holds. */
  total: number
}

/**
 * How far the review is: the count in a small badge and a row of segments, one per word.
 * A segment fills in for each word answered correctly; the next one glows to show where
 * the review stands.
 */
export function Progress({ intro, done, total }: ProgressProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm text-ink-soft">{intro}</p>
        <p
          role="status"
          className="rounded-full bg-white px-3.5 py-1.5 text-sm text-ink-soft tabular-nums shadow-[0_8px_18px_-12px_rgba(109,92,232,0.6)] ring-1 ring-ink/10"
        >
          <span className="font-semibold text-grape">{done}</span> of {total} correct
        </p>
      </div>

      <div
        role="progressbar"
        aria-label="Words answered correctly"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        className="flex gap-1.5"
      >
        {Array.from({ length: total }, (_, index) => (
          <span
            // The segments never change order, so their place is a safe key.
            key={index}
            className={`h-3 flex-1 rounded-full transition-[background-color,box-shadow] duration-500 ease-soft ${
              index < done
                ? 'bg-grape shadow-[0_6px_12px_-6px_rgba(109,92,232,0.85)]'
                : index === done
                  ? 'bg-lilac ring-1 ring-grape/40 motion-safe:animate-pulse'
                  : 'bg-ink/10'
            }`}
          />
        ))}
      </div>
    </div>
  )
}
