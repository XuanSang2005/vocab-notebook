import { useId, useMemo, useState, type ChangeEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { ApiError } from '../../api/http.ts'
import { topicsApi } from '../../api/topics.ts'
import { useLoad } from '../../api/useLoad.ts'
import { wordsApi } from '../../api/words.ts'
import { paths } from '../../routes.ts'
import type { ImportResult } from '../../types/word.ts'
import { Modal } from '../Modal.tsx'
import { errorText, primaryButton, quietButton } from '../styles.ts'
import { compactInput } from '../word-form/paper.ts'
import { TopicSelect } from '../word-form/TopicSelect.tsx'
import { DialogHeader } from './DialogHeader.tsx'
import {
  checkAgainstNotebook,
  IMPORT_MAX,
  readImport,
  wordsToImport,
  type ImportRow,
  type SeparatorChoice,
} from './importText.ts'
import { announceWordsChanged } from './wordsChanged.ts'

interface ImportDialogProps {
  open: boolean
  onClose: () => void
  /** The topic the words go in at first (null: none). The person can pick another. */
  defaultTopicId?: string | null
}

/**
 * The "Import words" pop-up: paste text or pick a file (Quizlet export, CSV, TSV), check the
 * preview, choose the topic, import. Pages that show words hear about it through
 * `useWordsChanged`.
 */
export function ImportDialog({ open, onClose, defaultTopicId = null }: ImportDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="import-dialog-title"
      focusId="import-text"
      width="max-w-[60rem]"
    >
      <div className="rounded-3xl bg-white shadow-[0_20px_50px_-24px_rgba(50,44,82,0.45)] ring-1 ring-ink/10">
        <DialogHeader id="import-dialog-title" title="Import words" onClose={onClose} />
        {/* Drawn only while open: each opening starts afresh and loads the notebook again. */}
        {open && <ImportForm defaultTopicId={defaultTopicId} onClose={onClose} />}
      </div>
    </Modal>
  )
}

/** The names of the separator choices, as the list shows them. */
const SEPARATOR_NAMES: Record<Exclude<SeparatorChoice, 'auto'>, string> = {
  '\t': 'Tab',
  ',': 'Comma',
  ';': 'Semicolon',
}

const PLACEHOLDER = `apple\tquả táo
serendipity\ta happy accident

or, with a header row:
term,meaning,example,ipa,partOfSpeech,tags,notes`

interface ImportFormProps {
  defaultTopicId: string | null
  onClose: () => void
}

function ImportForm({ defaultTopicId, onClose }: ImportFormProps) {
  const ids = { file: useId(), separator: useId(), summary: useId() }
  const wordsLoad = useLoad('words', () => wordsApi.list())
  const topicsLoad = useLoad('topics', () => topicsApi.list())
  const topics = useMemo(() => topicsLoad.data ?? [], [topicsLoad.data])

  const [text, setText] = useState('')
  const [choice, setChoice] = useState<SeparatorChoice>('auto')
  const [topicId, setTopicId] = useState<string | null>(defaultTopicId)
  const [fileError, setFileError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [result, setResult] = useState<{ answer: ImportResult; topicId: string | null } | null>(
    null,
  )

  const parsed = useMemo(() => readImport(text, choice), [text, choice])
  const rows = useMemo(
    () =>
      checkAgainstNotebook(parsed.rows, {
        words: wordsLoad.data ?? [],
        topics,
        topicId,
      }),
    [parsed, wordsLoad.data, topics, topicId],
  )
  const ready = wordsToImport(rows)
  const tooMany = ready.length > IMPORT_MAX

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // The same file can be picked again after editing the text.
    event.target.value = ''
    if (!file) return
    setFileError(null)
    try {
      setText(await file.text())
    } catch {
      setFileError('That file could not be read. Try copying its text in instead.')
    }
  }

  async function startImport() {
    if (importing || ready.length === 0 || tooMany) return
    setImporting(true)
    setFailure(null)
    try {
      const answer = await wordsApi.import({ topicId, words: ready })
      setResult({ answer, topicId })
      announceWordsChanged()
    } catch (cause) {
      setFailure(cause instanceof ApiError ? cause.message : 'The words could not be imported.')
    } finally {
      setImporting(false)
    }
  }

  if (result) {
    return (
      <ImportDone
        result={result.answer}
        topicName={topics.find((topic) => topic.id === result.topicId)?.name ?? null}
        topicPath={result.topicId ? paths.topic(result.topicId) : paths.unsorted}
        onMore={() => {
          setResult(null)
          setText('')
        }}
        onClose={onClose}
      />
    )
  }

  const detected = SEPARATOR_NAMES[parsed.separator]
  const skippedCount = rows.length - ready.length

  return (
    <div className="space-y-5 px-6 pt-4 pb-5">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <label htmlFor="import-text" className="block text-[0.8rem] font-medium text-ink-soft">
            Paste your words
          </label>
          <label
            htmlFor={ids.file}
            className="cursor-pointer text-sm font-medium text-grape underline-offset-2 hover:underline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-grape"
          >
            or choose a file (.csv, .tsv, .txt)
            <input
              id={ids.file}
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values"
              onChange={readFile}
              className="sr-only"
            />
          </label>
        </div>
        <textarea
          id="import-text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={PLACEHOLDER}
          rows={6}
          spellCheck={false}
          aria-describedby="import-help"
          className="mt-1.5 block w-full resize-y rounded-2xl bg-paper/60 px-4 py-3 font-mono text-sm text-ink ring-1 ring-ink/15 placeholder:text-ink-soft/55 focus:ring-2 focus:ring-grape focus:outline-none"
        />
        <p id="import-help" className="mt-1.5 text-xs leading-relaxed text-ink-soft">
          From Quizlet: open the set, choose Export, and copy the text (term and definition
          separated by a tab, comma or semicolon; one card per line). From a spreadsheet: save as
          CSV with a header row naming the columns: term, meaning, example, ipa, partOfSpeech, tags,
          notes, focus (the key words of a phrase).
        </p>
        {fileError && <p className={`${errorText} mt-1 text-xs!`}>{fileError}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={ids.separator} className="block text-[0.8rem] font-medium text-ink-soft">
            Columns separated by
          </label>
          <select
            id={ids.separator}
            value={choice}
            onChange={(event) => setChoice(event.target.value as SeparatorChoice)}
            className={`${compactInput} mt-1 h-9 cursor-pointer text-[0.95rem]`}
          >
            <option value="auto">
              {text.trim() === '' ? 'Detect by itself' : `Detect by itself (${detected})`}
            </option>
            {Object.entries(SEPARATOR_NAMES).map(([value, name]) => (
              <option key={name} value={value}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <TopicSelect
          id="import-topic"
          topics={topics}
          value={topicId}
          onChange={setTopicId}
          compact
        />
      </div>

      {rows.length > 0 && (
        <section aria-labelledby={ids.summary} className="space-y-2">
          <h3 id={ids.summary} className="text-sm font-medium">
            Preview{' '}
            <span className="font-normal text-ink-soft">
              · {rows.length} {rows.length === 1 ? 'row' : 'rows'}
              {parsed.format === 'header' ? ' (with a header row)' : ''} · {ready.length} to import
              {skippedCount > 0 ? ` · ${skippedCount} left out` : ''}
            </span>
          </h3>
          {parsed.ignoredColumns.length > 0 && (
            <p className="text-xs text-ink-soft">
              Columns left out: {parsed.ignoredColumns.map((name) => `“${name}”`).join(', ')}.
            </p>
          )}
          {wordsLoad.error && (
            <p className="text-xs text-ink-soft">
              Your words could not be loaded, so the preview cannot say which you already have.
              Those will still be skipped.
            </p>
          )}
          <PreviewTable rows={rows} />
        </section>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <div role="alert" className="mr-auto min-w-0">
          {failure && <p className={`${errorText} text-xs!`}>Not imported. {failure}</p>}
          {tooMany && (
            <p className={`${errorText} text-xs!`}>
              At most {IMPORT_MAX} words at a time. Import part of the list, then the rest.
            </p>
          )}
        </div>
        <button type="button" onClick={onClose} className={`${quietButton} px-4 py-2 text-sm`}>
          Cancel
        </button>
        <button
          type="button"
          onClick={startImport}
          disabled={importing || ready.length === 0 || tooMany}
          className={`${primaryButton} min-w-36 px-4 py-2 text-sm`}
        >
          {importing
            ? 'Importing…'
            : `Import ${ready.length === 1 ? '1 word' : `${ready.length} words`}`}
        </button>
      </div>
    </div>
  )
}

/** The rows as they will be imported, each with what is wrong or worth knowing. */
function PreviewTable({ rows }: { rows: ImportRow[] }) {
  return (
    <div className="max-h-80 overflow-auto rounded-2xl ring-1 ring-ink/10">
      <table className="w-full table-fixed border-collapse text-left text-sm">
        <thead className="sticky top-0 bg-paper text-xs text-ink-soft">
          <tr>
            <th scope="col" className="w-14 px-3 py-2 font-medium">
              Line
            </th>
            <th scope="col" className="w-[28%] px-3 py-2 font-medium">
              Term
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Meaning
            </th>
            <th scope="col" className="w-[32%] px-3 py-2 font-medium">
              Status
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink/[0.07]">
          {rows.map((row) => {
            const left = row.problems.length > 0
            return (
              <tr key={row.line} className={left ? 'bg-[#fdf1f1]' : undefined}>
                <td className="px-3 py-2 align-top text-ink-soft tabular-nums">{row.line}</td>
                <td className="truncate px-3 py-2 align-top font-medium" title={row.word.term}>
                  {row.word.term || <span className="text-ink-soft">—</span>}
                </td>
                <td className="truncate px-3 py-2 align-top" title={row.word.meaning}>
                  {row.word.meaning || <span className="text-ink-soft">—</span>}
                </td>
                <td className="px-3 py-2 align-top text-xs leading-snug">
                  {left ? (
                    <p className="text-[#b3261e]">Left out: {row.problems.join(' ')}</p>
                  ) : (
                    <p className="text-leaf-deep">Ready</p>
                  )}
                  {row.warnings.map((warning) => (
                    <p key={warning} className="mt-0.5 text-ink-soft">
                      {warning}
                    </p>
                  ))}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

interface ImportDoneProps {
  result: ImportResult
  /** The topic the words went in; null when they have none. */
  topicName: string | null
  topicPath: string
  onMore: () => void
  onClose: () => void
}

/** What happened: how many words were added, and which were left out by the server. */
function ImportDone({ result, topicName, topicPath, onMore, onClose }: ImportDoneProps) {
  // On the topic's own page the words are already there: no need for a link to it.
  const elsewhere = useLocation().pathname !== topicPath
  const added = result.created === 1 ? '1 word' : `${result.created} words`
  return (
    <div className="space-y-4 px-6 pt-4 pb-5">
      <p role="status" className="text-lg">
        <span aria-hidden className="mr-1.5 text-leaf-deep">
          ✓
        </span>
        Added {added} {topicName ? `to ${topicName}` : 'without a topic'}.
      </p>
      {result.skipped.length > 0 && (
        <div>
          <p className="text-sm text-ink-soft">
            {result.skipped.length === 1 ? '1 word was' : `${result.skipped.length} words were`}{' '}
            left out:
          </p>
          <ul className="mt-1 max-h-40 list-disc overflow-auto pl-5 text-sm">
            {result.skipped.map((skipped, index) => (
              <li key={`${skipped.term}-${index}`}>
                <span className="font-medium">{skipped.term}</span>: {skipped.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" onClick={onMore} className={`${quietButton} px-4 py-2 text-sm`}>
          Import more
        </button>
        {result.created > 0 && elsewhere && (
          <Link to={topicPath} onClick={onClose} className={`${quietButton} px-4 py-2 text-sm`}>
            Open {topicName ?? 'Unsorted'}
          </Link>
        )}
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className={`${primaryButton} min-w-24 px-4 py-2 text-sm`}
        >
          Done
        </button>
      </div>
    </div>
  )
}
