import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/http.ts'
import { topicsApi } from '../../api/topics.ts'
import { Modal } from '../../components/Modal.tsx'
import { errorText, primaryButton, quietButton } from '../../components/styles.ts'
import { compactInput } from '../../components/word-form/paper.ts'
import { countLabel } from '../../components/word-list/filters.ts'
import { paths } from '../../routes.ts'
import { TOPIC_LIMITS, type Topic } from '../../types/topic.ts'

interface ShareDialogProps {
  open: boolean
  onClose: () => void
  /** The topic to share, or the shared topic whose details are being changed. */
  topic: Topic
  /** Called with the topic as the server now has it, once the pop-up has closed. */
  onSaved: (topic: Topic) => void
}

/**
 * The pop-up for sharing a topic in the library: what the topic is about and the sharer's
 * name, both optional. For a topic that is already shared it changes those two, and can take
 * the topic back out.
 */
export function ShareDialog({ open, onClose, topic, onSaved }: ShareDialogProps) {
  const shared = topic.publishedAt !== null

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="share-dialog-title"
      focusId="share-description"
      width="max-w-[31rem]"
    >
      <div className="rounded-3xl bg-white shadow-[0_20px_50px_-24px_rgba(50,44,82,0.45)] ring-1 ring-ink/10">
        <header className="flex items-center justify-between gap-4 pt-4 pr-4 pl-6">
          <h2 id="share-dialog-title" className="font-display text-xl tracking-[-0.01em]">
            {shared ? 'In the library' : 'Share to the library'}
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

        <ShareForm
          // The form starts again from the topic whenever what the server holds changes.
          key={`${topic.id}|${topic.publishedAt}|${topic.description}|${topic.sharedBy}`}
          topic={topic}
          onCancel={onClose}
          onSaved={(saved) => {
            onClose()
            onSaved(saved)
          }}
        />
      </div>
    </Modal>
  )
}

interface ShareFormProps {
  topic: Topic
  onCancel: () => void
  onSaved: (topic: Topic) => void
}

function ShareForm({ topic, onCancel, onSaved }: ShareFormProps) {
  const shared = topic.publishedAt !== null
  const [description, setDescription] = useState(topic.description ?? '')
  const [sharedBy, setSharedBy] = useState(topic.sharedBy ?? '')
  /** Which request is in flight, if any. */
  const [busy, setBusy] = useState<'saving' | 'stopping' | null>(null)
  const [failure, setFailure] = useState<string | null>(null)

  const descriptionLength = Array.from(description.trim()).length
  const descriptionTooLong = descriptionLength > TOPIC_LIMITS.descriptionMax

  async function send(action: 'saving' | 'stopping') {
    if (busy) return
    setBusy(action)
    setFailure(null)
    try {
      onSaved(
        action === 'saving'
          ? await topicsApi.share(topic.id, {
              description: description.trim() || null,
              sharedBy: sharedBy.trim() || null,
            })
          : await topicsApi.unshare(topic.id),
      )
    } catch (cause) {
      setFailure(cause instanceof ApiError ? cause.message : 'Could not save. Please try again.')
    }
    setBusy(null)
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (descriptionTooLong) {
      document.getElementById('share-description')?.focus()
      return
    }
    void send('saving')
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-label={shared ? 'In the library' : 'Share to the library'}
      className="space-y-5 px-6 pt-3 pb-5"
    >
      <div className="text-[0.95rem] leading-relaxed text-ink-soft">
        {shared ? (
          <>
            <p>Anyone can read “{topic.name}” and its words.</p>
            {/* What can be done with the shared topic, apart from changing the details below. */}
            <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1 font-medium">
              <Link
                to={paths.libraryTopic(topic.id)}
                className="rounded text-grape underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape"
              >
                See it in the library
              </Link>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void send('stopping')}
                className="rounded text-[#b3261e] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape disabled:pointer-events-none disabled:opacity-50"
              >
                {busy === 'stopping' ? 'Stopping…' : 'Stop sharing'}
              </button>
            </div>
          </>
        ) : (
          <p>
            Anyone will be able to read “{topic.name}” and its {countLabel(topic.wordCount)}. Words
            you add or change later show up there too.
          </p>
        )}
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-3">
          <label
            htmlFor="share-description"
            className="block text-[0.8rem] font-medium text-ink-soft"
          >
            About this topic <span className="font-normal text-ink-soft/70">(optional)</span>
          </label>
          <span
            aria-hidden
            className={`text-xs tabular-nums ${descriptionTooLong ? 'text-[#b3261e]' : 'text-ink-soft/70'}`}
          >
            {descriptionLength}/{TOPIC_LIMITS.descriptionMax}
          </span>
        </div>
        <textarea
          id="share-description"
          rows={2}
          value={description}
          placeholder="Who is it for? What does it cover?"
          onChange={(event) => {
            setDescription(event.target.value)
            setFailure(null)
          }}
          aria-invalid={descriptionTooLong ? true : undefined}
          aria-describedby={descriptionTooLong ? 'share-description-error' : undefined}
          className={`${compactInput} mt-1 field-sizing-content min-h-14 resize-none text-base`}
        />
        {descriptionTooLong && (
          <p id="share-description-error" className={`${errorText} mt-1.5 text-xs!`}>
            Keep it to {TOPIC_LIMITS.descriptionMax} characters or fewer.
          </p>
        )}
      </div>

      <div>
        <label htmlFor="share-name" className="block text-[0.8rem] font-medium text-ink-soft">
          Your name <span className="font-normal text-ink-soft/70">(optional)</span>
        </label>
        <input
          id="share-name"
          type="text"
          value={sharedBy}
          maxLength={TOPIC_LIMITS.sharedByMax}
          placeholder="Shown as “Shared by …”"
          autoComplete="nickname"
          onChange={(event) => {
            setSharedBy(event.target.value)
            setFailure(null)
          }}
          className={`${compactInput} mt-1 text-base`}
        />
      </div>

      <div role="alert">{failure && <p className={`${errorText} text-xs!`}>{failure}</p>}</div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" onClick={onCancel} className={`${quietButton} px-4 py-2 text-sm`}>
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy !== null}
          className={`${primaryButton} min-w-28 px-4 py-2 text-sm`}
        >
          {busy === 'saving' ? 'Saving…' : shared ? 'Save changes' : 'Share topic'}
        </button>
      </div>
    </form>
  )
}
