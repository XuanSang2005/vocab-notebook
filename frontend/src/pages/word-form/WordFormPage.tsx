import { Link, useParams } from 'react-router'
import { useLoad } from '../../api/useLoad.ts'
import { wordsApi } from '../../api/words.ts'
import { NotePaper } from '../../components/NotePaper.tsx'
import { errorText, primaryButton } from '../../components/styles.ts'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { paths } from '../../routes.ts'
import { WordForm } from './WordForm.tsx'

/**
 * The add/edit word page. It serves two routes:
 * - `/app/new` adds a word;
 * - `/app/words/:id/edit` loads that word first, then lets the user change it.
 */
export function WordFormPage() {
  const { id } = useParams()
  usePageTitle(id === undefined ? 'New word' : 'Edit word')

  if (id === undefined) {
    return (
      <>
        <PageHeading title="New word" note="catch it before it slips away" />
        <WordForm />
      </>
    )
  }
  return <EditWord id={id} />
}

/** Edit mode: loads the word, then shows the form, or says why it cannot. */
function EditWord({ id }: { id: string }) {
  const { data: word, error, reload } = useLoad(id, () => wordsApi.get(id))

  if (word) {
    return (
      <>
        <PageHeading title="Edit word" note="make it clearer" />
        {/* `key`: going straight from one word to another starts a fresh form, not a mixed one. */}
        <WordForm key={word.id} word={word} />
      </>
    )
  }

  if (error?.status === 404) {
    return (
      <>
        <PageHeading title="This word is not in your notebook" />
        <p className="max-w-prose text-lg text-ink-soft">
          It may have been deleted, or the link may be wrong.
        </p>
        <Link to={paths.notebook} className={`${primaryButton} mt-6`}>
          Back to your words
        </Link>
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeading title="Edit word" note="make it clearer" />
        <div role="alert" className="max-w-prose">
          <p className="text-lg">This word could not be opened.</p>
          <p className={`mt-1 ${errorText}`}>{error.message}</p>
        </div>
        <button type="button" onClick={reload} className={`${primaryButton} mt-6`}>
          Try again
        </button>
      </>
    )
  }

  return (
    <>
      <PageHeading title="Edit word" note="make it clearer" />
      <LoadingWord />
    </>
  )
}

/** The page title, with an optional small handwritten note above it. */
function PageHeading({ title, note }: { title: string; note?: string }) {
  return (
    <header className="mb-8 sm:mb-10">
      {note && (
        <p aria-hidden="true" className="font-hand text-2xl text-grape">
          {note}
        </p>
      )}
      <h1 className="font-display text-4xl leading-[1.05] font-[380] tracking-[-0.03em] sm:text-5xl">
        {title}
      </h1>
    </header>
  )
}

/**
 * Shown while the word is being fetched: grey shapes where the fields and the preview will be,
 * so the page does not jump when the word arrives.
 */
function LoadingWord() {
  return (
    <div
      role="status"
      className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-14"
    >
      <p className="sr-only">Opening the word…</p>

      <div aria-hidden="true" className="animate-pulse space-y-6">
        <FieldShape height="h-14" />
        <FieldShape height="h-24" />
        <FieldShape height="h-24" />
        <FieldShape height="h-12" />
        <div className="h-11 w-36 rounded-full bg-grape/25" />
      </div>

      <div aria-hidden="true" className="lg:pt-10">
        <NotePaper size="page" className="pt-11 pr-7 pb-10 ring-1 ring-ink/5">
          <div className="animate-pulse space-y-4">
            <div className="h-10 w-3/5 rounded-full bg-ink/10" />
            <div className="h-4 w-full rounded-full bg-ink/10" />
            <div className="h-4 w-4/5 rounded-full bg-ink/10" />
            <div className="h-5 w-2/3 rounded-full bg-grape/20" />
          </div>
        </NotePaper>
      </div>
    </div>
  )
}

/** The outline of one form field: a short bar for the label and a box for the input. */
function FieldShape({ height }: { height: string }) {
  return (
    <div>
      <div className="mb-2 h-4 w-28 rounded-full bg-ink/10" />
      <div className={`rounded-2xl bg-white ring-1 ring-ink/10 ${height}`} />
    </div>
  )
}
