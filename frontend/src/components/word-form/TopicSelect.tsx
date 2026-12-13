import type { Topic } from '../../types/topic.ts'
import { FieldLabel } from './FieldLabel.tsx'
import { compactInput, fieldBody, fieldRow, paperInput } from './paper.ts'

interface TopicSelectProps {
  id: string
  topics: Topic[]
  /** The chosen topic's id, or null for none. */
  value: string | null
  onChange: (topicId: string | null) => void
  /** The small look used in the pop-up. */
  compact?: boolean
}

/** The "Topic" field of the word form: pick one of the user's topics, or none. */
export function TopicSelect({ id, topics, value, onChange, compact = false }: TopicSelectProps) {
  return (
    <div className={compact ? undefined : fieldRow}>
      <FieldLabel htmlFor={id} optional compact={compact}>
        Topic
      </FieldLabel>

      <div className={`relative ${compact ? 'mt-1' : fieldBody}`}>
        <select
          id={id}
          // An empty value stands for "no topic"; a <select> cannot hold null.
          value={value ?? ''}
          onChange={(event) => onChange(event.target.value === '' ? null : event.target.value)}
          className={`cursor-pointer appearance-none pr-8 ${compact ? `${compactInput} h-9 text-[0.95rem]` : `${paperInput} text-lg`}`}
        >
          <option value="">No topic</option>
          {topics.map((topic) => (
            <option key={topic.id} value={topic.id}>
              {topic.name}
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
    </div>
  )
}
