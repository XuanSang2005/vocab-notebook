import { Link } from 'react-router'
import { paths } from '../../routes.ts'
import type { Word } from '../../types/word.ts'
import { errorText, primaryButton, quietButton } from '../styles.ts'
import type { WordSave } from './useWordSave.ts'

interface WordFormFooterProps {
  /** The word being changed; undefined for a new one. */
  word?: Word
  save: WordSave
  /** True when the form has a "Save & add another" button. */
  canAddAnother: boolean
  /** See `WordForm`'s prop of the same name. */
  onCancel?: () => void
  /** The small look of the pop-up. */
  compact: boolean
}

/**
 * The bottom of the word form: the "kept" stamp pressed on when the word is saved, then the
 * bar with what happened to the last save, Cancel and the save buttons.
 */
export function WordFormFooter({
  word,
  save,
  canAddAnother,
  onCancel,
  compact,
}: WordFormFooterProps) {
  const { kept, checking, saving, savingNext, saveError, savedNote, busy } = save

  const cancel = onCancel ? (
    <button
      type="button"
      onClick={onCancel}
      className={compact ? `${quietButton} px-4 py-2 text-sm` : quietButton}
    >
      Cancel
    </button>
  ) : (
    <Link to={word ? paths.word(word.id) : paths.notebook} className={quietButton}>
      Cancel
    </Link>
  )
  const saveLabel = kept
    ? 'Kept!'
    : checking
      ? 'Penny is checking…'
      : saving && !savingNext
        ? 'Saving…'
        : word
          ? 'Save changes'
          : 'Save word'

  // The second save button, for adding several words in a row.
  const addAnotherButton = (className: string) =>
    canAddAnother && (
      <button
        type="submit"
        disabled={busy}
        onClick={() => save.chooseNext(true)}
        aria-keyshortcuts="Shift+Control+Enter Shift+Meta+Enter"
        title="Shift + Ctrl/⌘ + Enter"
        className={className}
      >
        {saving && savingNext ? 'Saving…' : 'Save & add another'}
      </button>
    )

  const saveButton = (className: string) => (
    <button
      ref={save.saveButton}
      type="submit"
      disabled={busy}
      onClick={() => save.chooseNext(false)}
      className={className}
    >
      {saveLabel}
    </button>
  )

  // "Saved “…”" after "Save & add another". Always in the page, so it is announced.
  const savedStatus = (className: string) => (
    <p role="status" className={className}>
      {savedNote && (
        <>
          <span aria-hidden className="mr-1 text-leaf-deep">
            ✓
          </span>
          {savedNote}
        </>
      )}
    </p>
  )

  // While Penny's corrections are shown, her panel holds the save buttons.
  const showSaveButtons = save.issues.length === 0

  if (compact) {
    return (
      <>
        {/* Pressed onto the card when the word is saved, just before the pop-up closes. */}
        <p
          aria-hidden
          className={`pointer-events-none absolute right-6 bottom-18 -rotate-12 rounded-full border-2 border-grape px-3 font-hand text-2xl text-grape transition-[opacity,scale] duration-300 ease-spring ${
            kept ? 'scale-100 opacity-100' : 'scale-150 opacity-0'
          }`}
        >
          kept ✓
        </p>

        <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-2 px-6 pb-5">
          <div className="mr-auto min-w-0">
            {/* Always in the page, so screen readers announce the message when it appears. */}
            <div role="alert">
              {saveError && <p className={`${errorText} text-xs!`}>Not saved. {saveError}</p>}
            </div>
            {!saveError && savedStatus('text-xs text-ink-soft')}
          </div>
          {cancel}
          {showSaveButtons && addAnotherButton(`${quietButton} px-4 py-2 text-sm`)}
          {showSaveButtons && saveButton(`${primaryButton} min-w-28 px-4 py-2 text-sm`)}
        </div>
      </>
    )
  }

  return (
    <>
      {/* Pressed onto the page when the word is saved, just before the next page opens. */}
      <p
        aria-hidden
        className={`pointer-events-none absolute right-8 bottom-28 -rotate-12 rounded-full border-[3px] border-grape px-5 py-1 font-hand text-4xl text-grape transition-[opacity,scale] duration-300 ease-spring md:right-14 ${
          kept ? 'scale-100 opacity-100' : 'scale-150 opacity-0'
        }`}
      >
        kept ✓
      </p>

      <div className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-dashed border-ink/15 bg-paper/70 py-4 pr-6 pl-14 md:pr-12 md:pl-57">
        <div className="min-w-0">
          {/* Always in the page, so screen readers announce the message when it appears. */}
          <div role="alert">{saveError && <p className={errorText}>Not saved. {saveError}</p>}</div>
          {!saveError && savedNote && savedStatus('text-sm text-ink-soft')}
          {!saveError && !savedNote && (
            <p className="hidden text-sm text-ink-soft md:block">
              <kbd className={keyCap}>Ctrl</kbd> or <kbd className={keyCap}>⌘</kbd> +{' '}
              <kbd className={keyCap}>Enter</kbd> to save
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          {cancel}
          {showSaveButtons && addAnotherButton(quietButton)}
          {showSaveButtons && saveButton(`${primaryButton} min-w-36`)}
        </div>
      </div>
    </>
  )
}

/** A small key, as drawn in keyboard hints. */
const keyCap = 'rounded-md bg-white px-1.5 py-0.5 font-sans text-xs text-ink ring-1 ring-ink/15'
