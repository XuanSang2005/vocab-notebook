import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ApiError } from '../../api/http.ts'
import { libraryApi } from '../../api/library.ts'
import { errorText, primaryButton, quietButton } from '../../components/styles.ts'
import { countLabel } from '../../components/word-list/filters.ts'
import { paths } from '../../routes.ts'
import type { LibraryCopyReport, LibraryTopicWithWords } from '../../types/library.ts'
import type { MyNotebook } from './useMyNotebook.ts'

interface AddTopicActionProps {
  topic: LibraryTopicWithWords
  /** The reader's notebook, or null when nobody is signed in. */
  notebook: MyNotebook | null
}

/** The link under the result that opens the new topic. */
const resultLink =
  'rounded font-medium text-grape underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape'

/**
 * "Add to my notebook" on a shared topic's band: copies the topic and the words the reader
 * does not have yet into a new topic of theirs, then says what was done, with a link to it.
 *
 * Someone who is not signed in gets "Sign in to add", which brings them back to this page.
 * A reader who already has every word (the sharer, for one) is told so instead of the button.
 */
export function AddTopicAction({ topic, notebook }: AddTopicActionProps) {
  const { pathname, search } = useLocation()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [report, setReport] = useState<LibraryCopyReport | null>(null)

  if (!notebook) {
    return (
      <Link
        to={paths.loginThenOpen(pathname + search)}
        className={`${quietButton} min-h-11 self-start`}
      >
        Sign in to add
      </Link>
    )
  }

  if (report) {
    return (
      <p role="status" className="max-w-2xl text-[0.95rem] text-pretty text-ink/85">
        {reportText(report)}{' '}
        {report.topic && (
          <Link to={paths.topic(report.topic.id)} className={resultLink}>
            Open ‘{report.topic.name}’
          </Link>
        )}
      </p>
    )
  }

  const newWords = topic.words.filter((word) => notebook.find(word.term) === null).length
  if (notebook.wordsLoaded && topic.words.length > 0 && newWords === 0) {
    return <p className="text-[0.95rem] text-ink/85">Every word here is in your notebook.</p>
  }

  async function add() {
    if (busy) return
    setBusy(true)
    setFailure(null)
    try {
      const done = await libraryApi.copyTopic(topic.id)
      setReport(done)
      // The new words now show as "In your notebook", and the new topic can be picked.
      notebook!.reload()
    } catch (cause) {
      setFailure(cause instanceof ApiError ? cause.message : 'Could not add. Please try again.')
    }
    setBusy(false)
  }

  const known = topic.words.length - newWords
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          disabled={busy || topic.words.length === 0}
          onClick={() => void add()}
          className={`${primaryButton} min-h-11`}
        >
          {busy ? 'Adding…' : 'Add to my notebook'}
        </button>
        {notebook.wordsLoaded && known > 0 && (
          <span className="text-sm text-ink/70">
            {countLabel(newWords)} new to you, {known} already in your notebook
          </span>
        )}
      </div>
      <div role="alert">{failure && <p className={errorText}>{failure}</p>}</div>
    </div>
  )
}

/**
 * The sentence that says what copying did: "Added 18 words to ‘Travel’, skipped 2 you already
 * had." When nothing was copied: "You already have every word of this topic."
 */
function reportText({ topic, added, skipped }: LibraryCopyReport): string {
  if (!topic) return 'You already have every word of this topic, so nothing was added.'
  const addedPart = `Added ${countLabel(added)} to ‘${topic.name}’`
  return skipped.length === 0
    ? `${addedPart}.`
    : `${addedPart}, skipped ${skipped.length} you already had.`
}
