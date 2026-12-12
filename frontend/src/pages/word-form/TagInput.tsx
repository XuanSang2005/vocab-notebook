import { useRef, useState, type KeyboardEvent } from 'react'
import { errorText, field } from '../../components/styles.ts'
import { WORD_LIMITS } from '../../types/word.ts'
import { FieldLabel, hintText } from './FieldLabel.tsx'
import { commitDraft, removeTag, tagTone, typeDraft, type TagFieldValue } from './tags.ts'

interface TagInputProps {
  id: string
  label: string
  /** The chips, the text being typed and the current complaint. The parent keeps this state. */
  value: TagFieldValue
  onChange: (value: TagFieldValue) => void
}

/**
 * The tag field: type a tag and press Enter or comma (or leave the field) to add it as a chip.
 * Each chip has a remove button, and Backspace in the empty input removes the last chip.
 * The rules for what a tag may look like live in `tags.ts`.
 */
export function TagInput({ id, label, value, onChange }: TagInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  // Read out by screen readers, which cannot see a chip appear or disappear.
  const [announcement, setAnnouncement] = useState('')

  const hintId = `${id}-hint`
  const errorId = `${id}-error`

  /** Passes the new state up and says which tag was added or removed. */
  const update = (next: TagFieldValue) => {
    const added = next.tags.filter((tag) => !value.tags.includes(tag))
    const removed = value.tags.filter((tag) => !next.tags.includes(tag))
    if (added.length > 0) setAnnouncement(`Added tag ${added.join(', ')}.`)
    if (removed.length > 0) setAnnouncement(`Removed tag ${removed.join(', ')}.`)
    onChange(next)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter while choosing a character in an input method (Vietnamese, Japanese...) is not ours.
    if (event.nativeEvent.isComposing) return

    if (event.key === 'Enter') {
      // Always stop Enter here: in this field it adds a tag, it must not save the form.
      event.preventDefault()
      update(commitDraft(value))
    } else if (event.key === 'Backspace' && value.draft === '' && value.tags.length > 0) {
      update(removeTag(value, value.tags.at(-1)!))
    }
  }

  const handleRemove = (tag: string) => {
    update(removeTag(value, tag))
    // The button that had focus is about to disappear; without this, keyboard users lose their place.
    inputRef.current?.focus()
  }

  return (
    <div>
      <FieldLabel htmlFor={id} optional>
        {label}
      </FieldLabel>

      <input
        ref={inputRef}
        id={id}
        type="text"
        value={value.draft}
        autoComplete="off"
        autoCapitalize="none"
        onChange={(event) => update(typeDraft(value, event.target.value))}
        onKeyDown={handleKeyDown}
        onBlur={() => update(commitDraft(value))}
        aria-invalid={value.error ? true : undefined}
        aria-describedby={value.error ? `${hintId} ${errorId}` : hintId}
        className={field}
      />

      <div className="mt-1.5 space-y-1">
        <p id={hintId} className={hintText}>
          Press Enter or comma after each tag. Up to {WORD_LIMITS.tagsMax}.
        </p>
        {/* Always in the page, so a message that appears while typing is read out. */}
        <div aria-live="polite">
          {value.error && (
            <p id={errorId} className={errorText}>
              {value.error}
            </p>
          )}
        </div>
      </div>

      {value.tags.length > 0 && (
        <ul aria-label="Tags added" className="mt-3 flex flex-wrap gap-2">
          {value.tags.map((tag, index) => (
            <li
              key={tag}
              className={`inline-flex h-9 max-w-full items-center rounded-full pl-3.5 text-sm text-ink ${tagTone(index)}`}
            >
              <span className="truncate">#{tag}</span>
              {/* The button looks small; `before:` stretches the area that takes a tap to 44px. */}
              <button
                type="button"
                aria-label={`Remove tag ${tag}`}
                onClick={() => handleRemove(tag)}
                className="relative grid size-9 shrink-0 place-items-center rounded-full text-ink-soft transition-colors duration-200 before:absolute before:-inset-1 hover:text-ink focus-visible:outline-2 focus-visible:outline-grape"
              >
                <svg aria-hidden viewBox="0 0 16 16" className="size-3.5">
                  <path
                    d="M4 4l8 8M12 4l-8 8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}

      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  )
}
