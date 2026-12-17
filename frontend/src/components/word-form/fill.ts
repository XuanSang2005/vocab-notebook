import type { FillWordContext, WordFill } from '../../api/agent.ts'
import type { WordFormValues } from './wordInput.ts'

/** The fields "Fill with Penny" can write, in the order they are named. */
export type FillField = 'meaning' | 'example' | 'ipa' | 'partOfSpeech' | 'focus'
export const FILL_FIELDS: FillField[] = ['meaning', 'example', 'ipa', 'partOfSpeech', 'focus']
export const FILL_NAMES: Record<FillField, string> = {
  meaning: 'meaning',
  example: 'example',
  ipa: 'pronunciation',
  partOfSpeech: 'part of speech',
  focus: 'key words',
}

/** Text for some of the fields Penny can write, as it goes into the form. */
export type FillPatch = Partial<Pick<WordFormValues, FillField>>

/** True for a field "Fill with Penny" can write. */
export const isFillField = (name: keyof WordFormValues): name is FillField =>
  (FILL_FIELDS as string[]).includes(name)

/** "a", "a and b", "a, b and c". */
export function listOf(names: string[]): string {
  return names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** What Penny proposes for each field, trimmed. An empty text means she has nothing for it. */
export function proposalOf(fill: WordFill): Pick<WordFormValues, FillField> {
  return {
    meaning: fill.meaningVi.trim(),
    example: fill.example.trim(),
    ipa: fill.ipa.trim(),
    partOfSpeech: fill.partOfSpeech,
    // Only for a phrase: a single word is its own key word.
    focus: fill.focus?.trim() ?? '',
  }
}

/**
 * What the learner has written already, which tells Penny which sense of the word they mean.
 * Undefined when they have written nothing but the term.
 */
export function fillContext(values: WordFormValues): FillWordContext | undefined {
  const context: FillWordContext = {}
  if (values.meaning.trim()) context.meaning = values.meaning.trim()
  if (values.example.trim()) context.example = values.example.trim()
  if (values.partOfSpeech) context.partOfSpeech = values.partOfSpeech
  return Object.keys(context).length > 0 ? context : undefined
}

/** What to do with Penny's answer, worked out against the form as it is now. */
export interface FillPlan {
  /** The meanings to offer as chips: hers first, then the other common ones. Empty for none. */
  meanings: string[]
  /** Her text for the fields that are empty: written straight in. Empty when none were. */
  write: FillPatch
  /**
   * With no field empty, her proposals that differ from what the learner wrote: shown under
   * the fields, never written on their own.
   */
  offers: Partial<Record<FillField, string>>
  /** What to tell the learner about it. */
  message: string
}

/**
 * Works out what Penny's answer does to the form. Only empty fields are written; when every
 * field she has something for is filled in already, her differing ideas become offers instead.
 */
export function fillPlan(answer: WordFill, current: WordFormValues): FillPlan {
  const proposal = proposalOf(answer)
  const choices = (answer.alternatives ?? []).map((meaning) => meaning.trim()).filter(Boolean)
  const meanings =
    choices.length > 0 ? [...new Set([proposal.meaning, ...choices].filter(Boolean))] : []

  const empty = FILL_FIELDS.filter(
    (field) => proposal[field] !== '' && current[field].trim() === '',
  )
  if (empty.length > 0) {
    const write: FillPatch = {}
    for (const field of empty) Object.assign(write, { [field]: proposal[field] })
    return {
      meanings,
      write,
      offers: {},
      message: `Penny filled in the ${listOf(empty.map((field) => FILL_NAMES[field]))}. Check before saving.`,
    }
  }

  // Nothing was empty: what the learner wrote stays, and Penny's ideas wait under the fields.
  const offers: Partial<Record<FillField, string>> = {}
  for (const field of FILL_FIELDS) {
    if (proposal[field] !== '' && proposal[field] !== current[field].trim()) {
      offers[field] = proposal[field]
    }
  }
  return {
    meanings,
    write: {},
    offers,
    message:
      Object.keys(offers).length > 0
        ? 'Everything is filled in already. Penny’s ideas are under the fields.'
        : 'Penny has nothing to add.',
  }
}
