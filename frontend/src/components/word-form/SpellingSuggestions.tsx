import { useEffect, useRef } from 'react'
import type { CheckedField, WordIssue } from '../../api/agent.ts'
import { primaryButton, quietButton } from '../styles.ts'

const FIELD_NAMES: Record<CheckedField, string> = {
  term: 'Word or phrase',
  meaning: 'Meaning',
  example: 'Example',
}

interface SpellingSuggestionsProps {
  /** What Penny would change. Never empty. */
  issues: WordIssue[]
  /** The text as typed, to show beside each correction. */
  typed: Record<CheckedField, string>
  /** Puts one correction into the form. */
  onUse: (issue: WordIssue) => void
  /** Puts every correction into the form and saves. */
  onUseAll: () => void
  /** Saves the word exactly as typed. */
  onKeep: () => void
  /** True while the word is being saved: the buttons are switched off. */
  busy: boolean
}

/**
 * Shown in the word form when Penny has found spelling or grammar slips in a word that is
 * about to be saved: each one with her correction, and the choice to take it or not.
 */
export function SpellingSuggestions({
  issues,
  typed,
  onUse,
  onUseAll,
  onKeep,
  busy,
}: SpellingSuggestionsProps) {
  const panel = useRef<HTMLElement>(null)

  // The panel appears in answer to "Save", so the keyboard focus (and a screen reader's
  // attention) moves to it.
  useEffect(() => {
    panel.current?.focus()
  }, [])

  return (
    <section
      ref={panel}
      tabIndex={-1}
      aria-labelledby="spelling-title"
      className="rounded-2xl bg-lilac/35 p-4 ring-1 ring-grape/15 focus:outline-none"
    >
      <h3 id="spelling-title" className="font-hand text-2xl leading-none text-grape">
        Penny spotted something
      </h3>

      <ul className="mt-3 space-y-3">
        {issues.map((issue) => (
          <li key={issue.field} className="rounded-xl bg-white/85 p-3 ring-1 ring-ink/10">
            <p className="text-xs font-medium tracking-wide text-ink-soft uppercase">
              {FIELD_NAMES[issue.field]}
            </p>
            <p className="mt-1 text-sm wrap-anywhere text-ink-soft line-through decoration-ink-soft/50">
              <span className="sr-only">You wrote: </span>
              {typed[issue.field]}
            </p>
            <p className="mt-0.5 text-[0.95rem] font-medium wrap-anywhere">
              <span className="sr-only">Suggested: </span>
              {issue.suggestion}
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <p className="min-w-0 text-xs wrap-anywhere text-ink-soft">{issue.note}</p>
              <button
                type="button"
                disabled={busy}
                onClick={() => onUse(issue)}
                aria-label={`Use this for ${FIELD_NAMES[issue.field].toLowerCase()}`}
                className={`${quietButton} min-h-9 px-3 py-1 text-sm`}
              >
                Use this
              </button>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={onKeep}
          className={`${quietButton} px-4 py-2 text-sm`}
        >
          Save as it is
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onUseAll}
          className={`${primaryButton} px-4 py-2 text-sm`}
        >
          {issues.length === 1 ? 'Apply and save' : 'Apply all and save'}
        </button>
      </div>
    </section>
  )
}
