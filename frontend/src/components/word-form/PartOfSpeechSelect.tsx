import type { ReactNode } from 'react'
import { PARTS_OF_SPEECH, type PartOfSpeech } from '../../types/word.ts'
import { FieldLabel } from './FieldLabel.tsx'
import { PennyMark, pennyTint } from './PennyMark.tsx'
import { compactInput, fieldBody, fieldRow, paperInput } from './paper.ts'
import { partOfSpeechLabel } from './partOfSpeech.ts'

interface PartOfSpeechSelectProps {
  id: string
  /** The chosen part of speech, or '' for none. */
  value: PartOfSpeech | ''
  onChange: (value: PartOfSpeech | '') => void
  /** True while the value is one Penny filled in and the learner has not changed. */
  filledByPenny?: boolean
  /** A note under the field, such as Penny's suggestion. */
  notice?: ReactNode
  /** The small look used in the pop-up. */
  compact?: boolean
}

/** The "Part of speech" field of the word form: one of PARTS_OF_SPEECH, or none. */
export function PartOfSpeechSelect({
  id,
  value,
  onChange,
  filledByPenny = false,
  notice,
  compact = false,
}: PartOfSpeechSelectProps) {
  const markId = `${id}-penny`
  const noticeId = `${id}-notice`
  const describedBy = [filledByPenny && markId, notice && noticeId].filter(Boolean).join(' ')

  return (
    <div className={compact ? undefined : fieldRow}>
      <FieldLabel htmlFor={id} optional compact={compact}>
        Part of speech
      </FieldLabel>

      <div className={compact ? 'mt-1' : fieldBody}>
        <div className="relative">
          <select
            id={id}
            value={value}
            onChange={(event) => onChange(event.target.value as PartOfSpeech | '')}
            aria-describedby={describedBy || undefined}
            className={`cursor-pointer appearance-none pr-8 ${compact ? `${compactInput} h-9 text-[0.95rem]` : `${paperInput} text-lg`} ${filledByPenny ? pennyTint : ''}`}
          >
            <option value="">Not set</option>
            {PARTS_OF_SPEECH.map((partOfSpeech) => (
              <option key={partOfSpeech} value={partOfSpeech}>
                {partOfSpeechLabel(partOfSpeech)}
              </option>
            ))}
          </select>
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            className="pointer-events-none absolute top-1/2 right-1 size-4 -translate-y-1/2 fill-none stroke-ink-soft stroke-[1.75]"
          >
            <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        {(filledByPenny || notice) && (
          <div className={`mt-1.5 space-y-1 ${compact ? 'text-xs' : 'text-sm'}`}>
            {filledByPenny && <PennyMark id={markId} />}
            {notice && <div id={noticeId}>{notice}</div>}
          </div>
        )}
      </div>
    </div>
  )
}
