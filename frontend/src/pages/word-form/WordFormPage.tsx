import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { topicsApi } from '../../api/topics.ts'
import { useLoad } from '../../api/useLoad.ts'
import { wordsApi } from '../../api/words.ts'
import { NotePaper } from '../../components/NotePaper.tsx'
import { errorText, primaryButton } from '../../components/styles.ts'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import { WordForm } from '../../components/word-form/WordForm.tsx'

/**
 * The edit page, at /app/words/:id/edit: loads the word, then shows it on the same sheet that
 * new words are written on, or says why it cannot. (New words are added from a pop-up on the
 * word list, not from a page.)
 */
export function WordFormPage() {
  // The route always has an id; the empty string only keeps the types simple.
  const { id = '' } = useParams()
  usePageTitle('Edit word')
  return <EditWord id={id} />
}

function EditWord({ id }: { id: string }) {
  const { data: word, error, reload } = useLoad(id, () => wordsApi.get(id))
  // For the "Topic" field. If the list fails to load the form still works, without that field.
  const { data: topics, loading: topicsLoading } = useLoad('topics', () => topicsApi.list())

  // Wait for the topics too (or for them to fail): a form shown earlier would have to be
  // started again when they arrive, and that would throw away what was typed meanwhile.
  if (word && !topicsLoading) {
    return (
      <Column>
        <PageHeading title="Edit word" note="make it clearer" />
        {/* `key`: going straight from one word to another starts a fresh form, not a mixed one. */}
        <WordForm key={word.id} word={word} topics={topics} />
      </Column>
    )
  }

  if (error?.status === 404) {
    return (
      <Column>
        <PageHeading title="This word is not in your notebook" />
        <p className="max-w-prose text-lg text-ink-soft">
          It may have been deleted, or the link may be wrong.
        </p>
        <Link to={paths.notebook} className={`${primaryButton} mt-6`}>
          Back to your words
        </Link>
      </Column>
    )
  }

  if (error) {
    return (
      <Column>
        <PageHeading title="Edit word" note="make it clearer" />
        <div role="alert" className="max-w-prose">
          <p className="text-lg">This word could not be opened.</p>
          <p className={`mt-1 ${errorText}`}>{error.message}</p>
        </div>
        <button type="button" onClick={reload} className={`${primaryButton} mt-6`}>
          Try again
        </button>
      </Column>
    )
  }

  return (
    <Column>
      <PageHeading title="Edit word" note="make it clearer" />
      <LoadingWord />
    </Column>
  )
}

/** The centred column the heading and the sheet share, so their left edges line up. */
function Column({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-3xl">{children}</div>
}

/** The page title, with an optional small handwritten note above it. */
function PageHeading({ title, note }: { title: string; note?: string }) {
  return (
    <header className="mb-7 sm:mb-9">
      {note && (
        <p aria-hidden="true" className="font-hand text-xl text-grape">
          {note}
        </p>
      )}
      <h1 className="font-display text-3xl leading-tight tracking-tight sm:text-4xl">{title}</h1>
    </header>
  )
}

/**
 * Shown while the word is being fetched: grey shapes on a sheet where the fields will be, so
 * the page does not jump when the word arrives.
 */
function LoadingWord() {
  return (
    <div role="status">
      <p className="sr-only">Opening the word…</p>
      <div aria-hidden="true">
        <NotePaper
          size="page"
          className="pt-14 pr-8 pb-12 shadow-[0_50px_100px_-50px_rgba(109,92,232,0.5)] ring-1 ring-ink/5"
        >
          <div className="animate-pulse space-y-8">
            <div className="h-12 w-3/5 rounded-full bg-ink/10" />
            <div className="space-y-3">
              <div className="h-5 w-full rounded-full bg-ink/10" />
              <div className="h-5 w-4/5 rounded-full bg-ink/10" />
            </div>
            <div className="h-6 w-2/3 rounded-full bg-grape/20" />
            <div className="flex gap-2">
              <div className="h-9 w-24 rounded-full bg-ink/10" />
              <div className="h-9 w-28 rounded-full bg-ink/10" />
            </div>
          </div>
        </NotePaper>
      </div>
    </div>
  )
}
