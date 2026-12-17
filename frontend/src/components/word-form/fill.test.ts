import { describe, expect, it } from 'vitest'
import type { WordFill } from '../../api/agent.ts'
import { fillContext, fillPlan, isFillField, listOf, proposalOf } from './fill.ts'
import { initialValues, type WordFormValues } from './wordInput.ts'

const answer: WordFill = {
  meaningVi: ' quả táo ',
  example: 'She ate an apple. ',
  ipa: '/ˈæp.əl/',
  partOfSpeech: 'noun',
}

const form = (values: Partial<WordFormValues> = {}): WordFormValues => ({
  ...initialValues(),
  term: 'apple',
  ...values,
})

describe('listOf', () => {
  it('joins names the way a sentence lists them', () => {
    expect(listOf([])).toBe('')
    expect(listOf(['meaning'])).toBe('meaning')
    expect(listOf(['meaning', 'example'])).toBe('meaning and example')
    expect(listOf(['meaning', 'example', 'pronunciation'])).toBe(
      'meaning, example and pronunciation',
    )
  })
})

describe('isFillField', () => {
  it('is true only for the fields Penny can write', () => {
    expect(isFillField('meaning')).toBe(true)
    expect(isFillField('focus')).toBe(true)
    expect(isFillField('term')).toBe(false)
    expect(isFillField('notes')).toBe(false)
  })
})

describe('proposalOf', () => {
  it('trims her text, and has no key words for a single word', () => {
    expect(proposalOf(answer)).toEqual({
      meaning: 'quả táo',
      example: 'She ate an apple.',
      ipa: '/ˈæp.əl/',
      partOfSpeech: 'noun',
      focus: '',
    })
    expect(proposalOf({ ...answer, focus: ' meet ' }).focus).toBe('meet')
  })
})

describe('fillContext', () => {
  it('is undefined when only the term is written', () => {
    expect(fillContext(form({ meaning: '   ' }))).toBeUndefined()
  })

  it('passes on what the learner wrote, trimmed', () => {
    expect(fillContext(form({ meaning: ' a fruit ', partOfSpeech: 'noun' }))).toEqual({
      meaning: 'a fruit',
      partOfSpeech: 'noun',
    })
  })
})

describe('fillPlan', () => {
  it('writes only the empty fields, and names them', () => {
    const plan = fillPlan(answer, form({ meaning: 'a fruit' }))
    expect(plan.write).toEqual({
      example: 'She ate an apple.',
      ipa: '/ˈæp.əl/',
      partOfSpeech: 'noun',
    })
    expect(plan.offers).toEqual({})
    expect(plan.message).toBe(
      'Penny filled in the example, pronunciation and part of speech. Check before saving.',
    )
  })

  it('offers her differing ideas when every field she has is filled in', () => {
    const plan = fillPlan(
      answer,
      form({ meaning: 'a fruit', example: 'She ate an apple.', ipa: '/x/', partOfSpeech: 'noun' }),
    )
    expect(plan.write).toEqual({})
    expect(plan.offers).toEqual({ meaning: 'quả táo', ipa: '/ˈæp.əl/' })
    expect(plan.message).toBe(
      'Everything is filled in already. Penny’s ideas are under the fields.',
    )
  })

  it('has nothing to add when the form already says what she would', () => {
    const plan = fillPlan(
      answer,
      form({
        meaning: 'quả táo',
        example: 'She ate an apple.',
        ipa: '/ˈæp.əl/',
        partOfSpeech: 'noun',
      }),
    )
    expect(plan.offers).toEqual({})
    expect(plan.message).toBe('Penny has nothing to add.')
  })

  it('offers her meaning first among the others, without repeats or blanks', () => {
    const plan = fillPlan({ ...answer, alternatives: [' trái táo ', '', 'quả táo'] }, form())
    expect(plan.meanings).toEqual(['quả táo', 'trái táo'])
    expect(fillPlan(answer, form()).meanings).toEqual([])
  })
})
