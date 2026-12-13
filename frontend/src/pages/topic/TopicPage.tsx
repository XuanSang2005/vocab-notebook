import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/http.ts'
import { reviewsApi } from '../../api/reviews.ts'
import { topicsApi } from '../../api/topics.ts'
import { useLoad } from '../../api/useLoad.ts'
import { wordsApi } from '../../api/words.ts'
import { useNewWord, useWordSaved } from '../../components/newWord.ts'
import { ExportDialog } from '../../components/import-export/ExportDialog.tsx'
import { ImportDialog } from '../../components/import-export/ImportDialog.tsx'
import { useWordsChanged } from '../../components/import-export/wordsChanged.ts'
import { NotePaper } from '../../components/NotePaper.tsx'
import { dangerButton, errorText, primaryButton, quietButton } from '../../components/styles.ts'
import { TopicDialog } from '../../components/TopicDialog.tsx'
import { countLabel } from '../../components/word-list/filters.ts'
import { FailedState, LoadingState } from '../../components/word-list/States.tsx'
import { WordList } from '../../components/word-list/WordList.tsx'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { useScrollMemory } from '../../hooks/useScrollMemory.ts'
import { paths } from '../../routes.ts'
import { TOPIC_TONES, type Topic } from '../../types/topic.ts'
import { ShareDialog } from './ShareDialog.tsx'

/** The id in the address that stands for "words without a topic". */
const UNSORTED = 'unsorted'

/**
 * One topic, at /app/topics/:id: its name on a coloured band, then its words as rows that
 * can be searched, filtered by tag and by how well they are known, and sorted.
 * /app/topics/unsorted shows the words that have no topic. A topic with words can be shared in
 * the library from here, and words can be imported into it (from Quizlet or a CSV file) or
 * exported (for Anki, or as CSV).
 *
 * Its "New word" buttons open the top bar's pop-up (see AppShell), starting on this topic; a
 * word saved there is loaded into the list in place, without the page being drawn again.
 */
export function TopicPage() {
  const { id = '' } = useParams()
  const isUnsorted = id === UNSORTED
  const wordsLoad = useLoad('words', () => wordsApi.list())
  const topicsLoad = useLoad('topics', () => topicsApi.list())
  // How well each word is known. Never waited for: the list shows without it, and gets its
  // level filter and dots when it arrives. If it fails, they are simply left out.
  const masteryLoad = useLoad(`mastery:${id}`, () => reviewsApi.mastery(id))
  /** Which pop-up is open, if any. */
  const [dialog, setDialog] = useState<'topic' | 'share' | 'import' | 'export' | null>(null)
  const openNewWord = useNewWord()
  const addWord = () => openNewWord({ topicId: isUnsorted ? null : id })

  const words = wordsLoad.data
  const topics = topicsLoad.data
  const topic = topics?.find((candidate) => candidate.id === id)
  const error = wordsLoad.error ?? topicsLoad.error
  const reload = () => {
    wordsLoad.reload()
    topicsLoad.reload()
    masteryLoad.reload()
  }
  // A word saved from the pop-up may belong here, and changes the topics' word counts.
  useWordSaved(reload)
  // So do words imported from here or from the account menu.
  useWordsChanged(reload)

  const name = isUnsorted ? 'Unsorted' : topic?.name
  usePageTitle(name ?? 'Topic')
  // Coming back from a word's page lands where the list was scrolled. Wait for the levels too
  // (or their failure): their filter and dots change the height of what comes before.
  useScrollMemory(
    words !== undefined &&
      topics !== undefined &&
      (masteryLoad.data !== undefined || masteryLoad.error !== null),
  )

  const backLink = (
    <Link
      to={paths.notebook}
      className="-mb-1 inline-flex min-h-11 items-center gap-2 self-start rounded-full pr-3 text-ink-soft transition-colors duration-200 hover:text-grape focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
    >
      <svg
        aria-hidden
        viewBox="0 0 16 16"
        className="size-4 fill-none stroke-current stroke-[1.75]"
      >
        <path d="M13 8H3M7 4L3 8l4 4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      All topics
    </Link>
  )

  if (error) {
    return (
      <div className="flex flex-col gap-5">
        {backLink}
        <FailedState message={error.message} onRetry={reload} />
      </div>
    )
  }

  if (words === undefined || topics === undefined) {
    return (
      <div className="flex flex-col gap-5">
        {backLink}
        <p role="status" className="sr-only">
          Loading the topic…
        </p>
        <LoadingState />
      </div>
    )
  }

  if (!isUnsorted && !topic) {
    return (
      <div className="flex flex-col gap-5">
        {backLink}
        <section className="rounded-3xl border border-dashed border-ink/20 px-6 py-12 text-center">
          <h1 className="font-display text-3xl tracking-tight">
            This topic is not in your notebook
          </h1>
          <p className="mt-2 text-ink-soft">It may have been deleted.</p>
          <Link to={paths.notebook} className={`${primaryButton} mt-6 min-h-11`}>
            See all your topics
          </Link>
        </section>
      </div>
    )
  }

  const topicWords = words.filter((word) => word.topicId === (isUnsorted ? null : id))

  return (
    <div className="flex flex-col gap-5">
      {backLink}

      <NotePaper
        size="page"
        tone={topic ? TOPIC_TONES[topic.color] : 'bg-white'}
        className="py-6 pr-6 shadow-[0_24px_44px_-30px_rgba(109,92,232,0.5)] sm:py-8 sm:pr-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <p className="text-sm text-ink/70">
              {isUnsorted ? 'Words without a topic' : 'Topic'} · {countLabel(topicWords.length)}
            </p>
            <h1 className="mt-1 font-display text-4xl leading-[1.05] font-[380] tracking-[-0.03em] wrap-anywhere sm:text-5xl">
              {name}
            </h1>
          </div>
          <div className="flex flex-wrap items-start gap-2">
            <button
              type="button"
              onClick={() => setDialog('import')}
              className={`${quietButton} min-h-11 px-4 py-2 text-sm`}
            >
              Import
            </button>
            {topicWords.length > 0 && (
              <button
                type="button"
                onClick={() => setDialog('export')}
                className={`${quietButton} min-h-11 px-4 py-2 text-sm`}
              >
                Export
              </button>
            )}
            {topicWords.length > 0 && (
              <Link
                to={paths.reviewTopic(id)}
                className={`${quietButton} min-h-11 px-4 py-2 text-sm`}
              >
                Review these words
              </Link>
            )}
            {/* Only a topic with words can be shared; one that is shared keeps its button
                even when its last word is gone, so it can still be taken back. */}
            {topic && (topicWords.length > 0 || topic.publishedAt !== null) && (
              <button
                type="button"
                onClick={() => setDialog('share')}
                className={`${quietButton} min-h-11 px-4 py-2 text-sm`}
              >
                {topic.publishedAt !== null ? (
                  <>
                    <svg
                      aria-hidden
                      viewBox="0 0 16 16"
                      className="size-4 fill-none stroke-leaf-deep stroke-2"
                    >
                      <path d="m3.5 8.5 3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    In the library
                  </>
                ) : (
                  'Share to library'
                )}
              </button>
            )}
            {topic && (
              <TopicActions key={topic.id} topic={topic} onEdit={() => setDialog('topic')} />
            )}
          </div>
        </div>
      </NotePaper>

      <WordList
        words={topicWords}
        mastery={masteryLoad.data}
        onAdd={addWord}
        empty={
          <section className="rounded-3xl border border-dashed border-ink/20 px-6 py-12 text-center">
            <h2 className="font-display text-2xl tracking-tight">
              {isUnsorted ? 'Every word has a topic' : 'No words in this topic yet'}
            </h2>
            <p className="mt-2 text-ink-soft">
              {isUnsorted
                ? 'Words you add without choosing a topic will wait here.'
                : 'Add the first one and it will show up here.'}
            </p>
            <button type="button" onClick={addWord} className={`${primaryButton} mt-6 min-h-11`}>
              <span aria-hidden className="text-base leading-none">
                +
              </span>
              New word
            </button>
          </section>
        }
      />

      {topic && (
        <TopicDialog
          open={dialog === 'topic'}
          onClose={() => setDialog(null)}
          topic={topic}
          onSaved={reload}
        />
      )}
      <ImportDialog
        open={dialog === 'import'}
        onClose={() => setDialog(null)}
        defaultTopicId={isUnsorted ? null : id}
      />
      <ExportDialog
        open={dialog === 'export'}
        onClose={() => setDialog(null)}
        scope={{ topicId: isUnsorted ? null : id }}
      />
      {topic && (
        <ShareDialog
          open={dialog === 'share'}
          onClose={() => setDialog(null)}
          topic={topic}
          onSaved={reload}
        />
      )}
    </div>
  )
}

interface TopicActionsProps {
  topic: Topic
  onEdit: () => void
}

/**
 * "Edit" and "Delete" for a topic. Delete asks first, in the page: the buttons are replaced
 * by a short question until the user answers.
 */
function TopicActions({ topic, onEdit }: TopicActionsProps) {
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  async function deleteTopic() {
    setDeleting(true)
    setFailure(null)
    try {
      await topicsApi.remove(topic.id)
      navigate(paths.notebook, { replace: true })
    } catch (cause) {
      // Already gone is as good as deleted.
      if (cause instanceof ApiError && cause.status === 404) {
        navigate(paths.notebook, { replace: true })
        return
      }
      setDeleting(false)
      setFailure(cause instanceof ApiError ? cause.message : 'Could not delete the topic.')
    }
  }

  if (!confirming) {
    return (
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onEdit}
          className={`${quietButton} min-h-11 px-4 py-2 text-sm`}
        >
          Edit
        </button>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className={`${quietButton} min-h-11 px-4 py-2 text-sm text-[#b3261e]!`}
        >
          Delete
        </button>
      </div>
    )
  }

  return (
    <div
      role="group"
      aria-label="Delete this topic?"
      className="rounded-2xl bg-white/85 p-4 ring-1 ring-ink/10"
    >
      <p className="font-medium">Delete this topic?</p>
      <p className="mt-0.5 text-sm text-ink-soft">
        Its {countLabel(topic.wordCount)} will stay in your notebook, unsorted.
        {topic.publishedAt !== null && ' The topic will leave the library.'}
      </p>
      <div role="alert">{failure && <p className={`${errorText} mt-1`}>{failure}</p>}</div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          autoFocus
          disabled={deleting}
          onClick={deleteTopic}
          className={`${dangerButton} min-h-11 px-4 py-2 text-sm`}
        >
          {deleting ? 'Deleting…' : 'Delete topic'}
        </button>
        <button
          type="button"
          disabled={deleting}
          onClick={() => setConfirming(false)}
          className={`${quietButton} min-h-11 px-4 py-2 text-sm`}
        >
          Keep it
        </button>
      </div>
    </div>
  )
}
