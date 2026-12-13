import { describe, expect, it } from 'vitest'
import type { PartOfSpeech } from '../../types/word.ts'
import {
  allowedSlips,
  editDistance,
  gradeTyped,
  looseForm,
  spellingDiff,
  type GradedWord,
} from './spelling.ts'

function word(term: string, partOfSpeech: PartOfSpeech | null = null): GradedWord {
  return { id: term, term, partOfSpeech }
}

describe('editDistance', () => {
  it.each([
    ['', '', 0],
    ['', 'abc', 3],
    ['layover', 'layover', 0],
    ['layovr', 'layover', 1], // a letter left out
    ['layoveer', 'layover', 1], // a letter too many
    ['layuver', 'layover', 1], // a letter changed
    ['hte', 'the', 1], // two neighbours swapped
    ['recieve', 'receive', 1],
    ['kitten', 'sitting', 3],
    ['café', 'cafe', 1], // counts characters, not code units
  ])('%s → %s is %i', (a, b, distance) => {
    expect(editDistance(a, b)).toBe(distance)
    expect(editDistance(b, a)).toBe(distance)
  })
})

describe('allowedSlips', () => {
  it('allows none up to 3 letters, 1 up to 8, then 2', () => {
    expect([1, 3, 4, 8, 9, 20].map(allowedSlips)).toEqual([0, 0, 1, 1, 2, 2])
  })
})

describe('looseForm', () => {
  it('ignores case, spacing, accents, curly apostrophes and hyphens', () => {
    expect(looseForm('  Well-Known ')).toBe('well known')
    expect(looseForm('well   known')).toBe('well known')
    expect(looseForm('well - known')).toBe('well known')
    expect(looseForm('Café')).toBe('cafe')
    expect(looseForm('café')).toBe('cafe')
    expect(looseForm('Don’t')).toBe("don't")
  })

  it('drops a leading "to" from verbs, and from terms without a part of speech', () => {
    expect(looseForm('To abandon', 'verb')).toBe('abandon')
    expect(looseForm('to give up', 'phrasal-verb')).toBe('give up')
    expect(looseForm('to abandon')).toBe('abandon')
    expect(looseForm('to date', 'idiom')).toBe('to date')
    expect(looseForm('to', 'verb')).toBe('to')
  })

  it('drops a leading article from nouns only', () => {
    expect(looseForm('an apple', 'noun')).toBe('apple')
    expect(looseForm('The Hague', 'noun')).toBe('hague')
    expect(looseForm('a lot', 'phrase')).toBe('a lot')
    expect(looseForm('a lot')).toBe('a lot')
    expect(looseForm('another', 'noun')).toBe('another')
  })
})

describe('gradeTyped', () => {
  const layover = word('layover', 'noun')

  it('is exact for the term apart from case and spacing', () => {
    expect(gradeTyped('layover', layover)).toBe('exact')
    expect(gradeTyped('  LayOver ', layover)).toBe('exact')
  })

  it('is exact without accents, with any apostrophe, and with a hyphen or a space', () => {
    expect(gradeTyped('cafe', word('café'))).toBe('exact')
    expect(gradeTyped('naive', word('naïve'))).toBe('exact')
    expect(gradeTyped("don't", word('don’t'))).toBe('exact')
    expect(gradeTyped('don’t', word("don't"))).toBe('exact')
    expect(gradeTyped('well known', word('well-known'))).toBe('exact')
    expect(gradeTyped('well-known', word('well known'))).toBe('exact')
  })

  it('is exact with or without "to" for a verb and an article for a noun', () => {
    expect(gradeTyped('to abandon', word('abandon', 'verb'))).toBe('exact')
    expect(gradeTyped('abandon', word('to abandon', 'verb'))).toBe('exact')
    expect(gradeTyped('abandon', word('to abandon'))).toBe('exact')
    expect(gradeTyped('the layover', layover)).toBe('exact')
    expect(gradeTyped('a layover', layover)).toBe('exact')
    expect(gradeTyped('lot', word('a lot', 'phrase'))).toBe('wrong')
  })

  it('is always wrong for an empty answer', () => {
    expect(gradeTyped('', layover)).toBe('wrong')
    expect(gradeTyped('   ', layover)).toBe('wrong')
    expect(gradeTyped('-', layover)).toBe('wrong')
    expect(gradeTyped('the', layover)).toBe('wrong')
  })

  it('allows no slip in a short term', () => {
    expect(gradeTyped('cat', word('car'))).toBe('wrong')
    expect(gradeTyped('teh', word('the'))).toBe('wrong')
    expect(gradeTyped('ox', word('ax'))).toBe('wrong')
  })

  it('is close one slip off a medium term, wrong two off', () => {
    expect(gradeTyped('layovr', layover)).toBe('close')
    expect(gradeTyped('layoevr', layover)).toBe('close') // a swap is one slip
    expect(gradeTyped('layovers', layover)).toBe('close')
    expect(gradeTyped('lay over', layover)).toBe('close')
    expect(gradeTyped('lauovr', layover)).toBe('wrong')
    expect(gradeTyped('zeel', word('zeal'))).toBe('close')
    expect(gradeTyped('zzzz', word('zeal'))).toBe('wrong')
  })

  it('is close two slips off a long term, wrong three off', () => {
    const serendipity = word('serendipity')
    expect(gradeTyped('serendipty', serendipity)).toBe('close')
    expect(gradeTyped('serendepty', serendipity)).toBe('close')
    expect(gradeTyped('srendepty', serendipity)).toBe('wrong')
    expect(gradeTyped('neccesary', word('necessary'))).toBe('close')
  })

  it('counts letters, not spaces, to pick the slips allowed', () => {
    // "go on" has 4 letters: one slip is allowed.
    expect(gradeTyped('go onn', word('go on'))).toBe('close')
    // "a la" has 3: none is.
    expect(gradeTyped('a lo', word('a la', 'phrase'))).toBe('wrong')
  })

  it('counts a slip in a term with accents like any other', () => {
    expect(gradeTyped('cafee', word('café'))).toBe('close')
  })

  it('is wrong, not close, when the answer is another word of the notebook', () => {
    const effect = word('effect', 'noun')
    const pool = [effect, word('affect', 'verb'), layover]
    expect(gradeTyped('affect', effect, pool)).toBe('wrong')
    expect(gradeTyped('to affect', effect, pool)).toBe('wrong')
    expect(gradeTyped('effect', effect, pool)).toBe('exact')
    expect(gradeTyped('efect', effect, pool)).toBe('close')
    // Without the notebook, "affect" can only look like a slip.
    expect(gradeTyped('affect', effect)).toBe('close')
  })

  it('is wrong when the answer is nearer to another word of the notebook than to the term', () => {
    const stationary = word('stationary')
    // Two slips off "stationary", one off "stationery".
    expect(gradeTyped('stationeri', stationary)).toBe('close')
    expect(gradeTyped('stationeri', stationary, [stationary, word('stationery')])).toBe('wrong')
    // As near to both: still a slip.
    expect(gradeTyped('stationiry', stationary, [stationary, word('stationery')])).toBe('close')
  })

  it('tells words apart by their accents when the notebook holds both', () => {
    const asked = word('bàn')
    expect(gradeTyped('bán', asked, [asked, word('bán')])).toBe('wrong')
    expect(gradeTyped('ban', asked, [asked, word('bán')])).toBe('exact')
    expect(gradeTyped('resume', word('résumé'), [word('résumé'), word('resume')])).toBe('wrong')
  })

  it('does not count the word itself, or a copy of it, as another word', () => {
    const copy = { id: 'other', term: 'Layover', partOfSpeech: null }
    expect(gradeTyped('layovr', layover, [layover, copy])).toBe('close')
    expect(gradeTyped('layover', layover, [layover, copy])).toBe('exact')
  })
})

describe('spellingDiff', () => {
  const marked = (segments: { text: string; wrong: boolean }[]) =>
    segments.map(({ text, wrong }) => (wrong ? `[${text}]` : text)).join('')

  it('marks a letter left out in the term', () => {
    const diff = spellingDiff('layovr', word('layover'))
    expect(marked(diff.term)).toBe('layov[e]r')
    expect(marked(diff.answer)).toBe('layovr')
  })

  it('marks a letter too many in the answer', () => {
    const diff = spellingDiff('layoveer', word('layover'))
    expect(marked(diff.term)).toBe('layover')
    expect(marked(diff.answer)).toBe('layov[e]er')
  })

  it('marks a changed letter on both sides, and both letters of a swap', () => {
    expect(marked(spellingDiff('layuver', word('layover')).term)).toBe('lay[o]ver')
    const swapped = spellingDiff('recieve', word('receive'))
    expect(marked(swapped.term)).toBe('rec[ei]ve')
    expect(marked(swapped.answer)).toBe('rec[ie]ve')
  })

  it('keeps the term and the answer as written, and never marks what does not count', () => {
    const diff = spellingDiff('  To  Abandn ', word('abandon', 'verb'))
    expect(marked(diff.answer)).toBe('To Abandn')
    expect(marked(diff.term)).toBe('aband[o]n')
    expect(marked(spellingDiff('Cafee', word('Café')).term)).toBe('Café')
    expect(marked(spellingDiff('Cafee', word('Café')).answer)).toBe('Caf[e]e')
    expect(marked(spellingDiff('well knwon', word('well-known')).term)).toBe('well-kn[ow]n')
  })
})
