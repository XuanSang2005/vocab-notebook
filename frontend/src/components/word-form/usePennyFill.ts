import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { fillWord, type WordFill } from '../../api/agent.ts'
import { ApiError } from '../../api/http.ts'
import { fillContext, fillPlan, isFillField, type FillField, type FillPatch } from './fill.ts'
import type { FillStatus } from './PennyFill.tsx'
import { useOnScreen } from './useOnScreen.ts'
import type { WordFormValues } from './wordInput.ts'

interface PennyFillOptions {
  values: WordFormValues
  setValues: Dispatch<SetStateAction<WordFormValues>>
  /** Called whenever Penny writes into the form: corrections asked for the old text are void. */
  onWrite: () => void
}

/**
 * "Fill with Penny" for the word form: asks her for the fields from the term, writes her text
 * into the empty ones with her marker, and keeps her ideas for the others as offers. A field
 * the learner changes is theirs again; a new term drops whatever she said about the old one.
 */
export function usePennyFill({ values, setValues, onWrite }: PennyFillOptions) {
  const onScreen = useOnScreen()
  /** Where "Fill with Penny" stands, and what to say about it. */
  const [fill, setFill] = useState<{ status: FillStatus; message: string }>({
    status: 'idle',
    message: '',
  })
  /** The fields Penny filled in that the learner has not changed since: they get a marker. */
  const [filledByPenny, setFilledByPenny] = useState<FillField[]>([])
  /** Penny's proposals for fields the learner had already filled in, shown under them. */
  const [offers, setOffers] = useState<Partial<Record<FillField, string>>>({})
  /** The meanings Penny offers as chips: hers first, then the other common ones. */
  const [meaningChoices, setMeaningChoices] = useState<string[]>([])
  // Counts "Fill with Penny" requests. Changing the term counts as well, so an answer that
  // comes back for an older request (or an older term) is dropped.
  const fillRequest = useRef(0)
  // The form's values as last drawn, for an answer that arrives after the learner typed more.
  const latestValues = useRef(values)
  useEffect(() => {
    latestValues.current = values
  })

  /** Forgets what Penny filled in for an older term, and drops any answer still on its way. */
  function forgetFill() {
    fillRequest.current++
    setFill((current) => (current.status === 'idle' ? current : { status: 'idle', message: '' }))
    setOffers((current) => (Object.keys(current).length === 0 ? current : {}))
    setMeaningChoices((current) => (current.length === 0 ? current : []))
  }

  /** The learner changed a field: it is theirs now, so Penny's marker and proposal go. */
  function takeOver(name: keyof WordFormValues) {
    if (name === 'term') {
      forgetFill()
      return
    }
    if (!isFillField(name)) return
    setFilledByPenny((current) =>
      current.includes(name) ? current.filter((field) => field !== name) : current,
    )
    setOffers((current) => {
      if (!(name in current)) return current
      const rest = { ...current }
      delete rest[name]
      return rest
    })
  }

  /** Writes Penny's text into fields, with her marker on them. */
  function writeFromPenny(patch: FillPatch) {
    const fields = Object.keys(patch) as FillField[]
    setValues((current) => ({ ...current, ...patch }))
    setFilledByPenny((current) => [
      ...current.filter((field) => !fields.includes(field)),
      ...fields,
    ])
    setOffers((current) => {
      const rest = { ...current }
      for (const field of fields) delete rest[field]
      return rest
    })
    // Penny's corrections were for the old text.
    onWrite()
  }

  /**
   * Asks Penny to fill in the word from its term. Only empty fields are written; when every
   * field is filled in already, her proposals are shown under the fields instead.
   */
  async function fillWithPenny() {
    const term = values.term.trim()
    if (term === '' || fill.status === 'loading') return
    const request = ++fillRequest.current
    setFill({ status: 'loading', message: 'Penny is reading the word…' })
    setOffers({})
    setMeaningChoices([])

    let answer: WordFill
    try {
      answer = await fillWord(term, fillContext(values))
    } catch (cause) {
      if (!onScreen.current || request !== fillRequest.current) return
      setFill({
        status: 'error',
        message:
          cause instanceof ApiError
            ? cause.message
            : 'Penny could not fill in this word. Please try again.',
      })
      return
    }
    if (!onScreen.current || request !== fillRequest.current) return

    const plan = fillPlan(answer, latestValues.current)
    setMeaningChoices(plan.meanings)
    if (Object.keys(plan.write).length > 0) writeFromPenny(plan.write)
    else setOffers(plan.offers)
    setFill({ status: 'done', message: plan.message })
  }

  /** A clean start for the next word: nothing Penny wrote or said stays. */
  function reset() {
    forgetFill()
    setFilledByPenny([])
  }

  return {
    status: fill.status,
    message: fill.message,
    filledByPenny,
    offers,
    meaningChoices,
    fillWithPenny,
    takeOver,
    writeFromPenny,
    reset,
  }
}
