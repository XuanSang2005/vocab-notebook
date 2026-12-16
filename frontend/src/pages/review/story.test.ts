import { describe, expect, it } from 'vitest'
import type { DueItem, ReviewStateName } from '../../types/review.ts'
import type { Word } from '../../types/word.ts'
import { blanksOf, gradeBlank, pickStoryWords, STORY_WORDS } from './story.ts'

function word(id: string, term: string, partOfSpeech: Word['partOfSpeech'] = null): Word {
  return {
    id,
    term,
    meaning: `meaning of ${term}`,
    example: null,
    partOfSpeech,
    tags: [],
    topicId: null,
    createdAt: '2026-01-01T10:00:00Z',
  }
}

const at = (state: ReviewStateName, one: Word): DueItem => ({
  word: one,
  review: { due: state === 'new' ? null : '2026-01-05T10:00:00Z', state, reps: 1, lapses: 0 },
})

describe('pickStoryWords', () => {
  const inTopic = (topicId: string | null, id: string): Word => ({ ...word(id, id), topicId })
  const words = Array.from({ length: 8 }, (_, index) => inTopic('t', `w${index}`))
  const ids = (picked: Word[] | null) => picked?.map((one) => one.id)

  it(`needs at least ${STORY_WORDS.min} words`, () => {
    expect(pickStoryWords(words.slice(0, 3).map((one) => at('review', one)))).toBeNull()
    expect(pickStoryWords([])).toBeNull()
  })

  it(`takes at most ${STORY_WORDS.max}, in the order the server ranked them`, () => {
    const picked = pickStoryWords(words.map((one) => at('review', one)))
    expect(ids(picked)).toEqual(['w0', 'w1', 'w2', 'w3', 'w4', 'w5'])
  })

  it('puts words met before ahead of new ones, and uses new ones to make up the number', () => {
    const due = [
      at('new', words[0]!),
      at('review', words[1]!),
      at('new', words[2]!),
      at('relearning', words[3]!),
      at('learning', words[4]!),
    ]
    expect(ids(pickStoryWords(due))).toEqual(['w1', 'w3', 'w4', 'w0', 'w2'])
  })

  it('keeps to one topic when one has enough words due, so the story has one subject', () => {
    const due = [
      at('review', inTopic('work', 'work1')),
      at('review', inTopic('food', 'food1')),
      at('review', inTopic('food', 'food2')),
      at('review', inTopic('family', 'family1')),
      at('review', inTopic('food', 'food3')),
      at('new', inTopic('food', 'food4')),
      at('review', inTopic('work', 'work2')),
    ]
    expect(ids(pickStoryWords(due))).toEqual(['food1', 'food2', 'food3', 'food4'])
  })

  it('of the topics with enough words, takes the one whose words come first', () => {
    const due = [
      ...['a1', 'a2', 'a3', 'a4'].map((id) => at('new', inTopic('a', id))),
      ...['b1', 'b2', 'b3', 'b4'].map((id) => at('review', inTopic('b', id))),
    ]
    expect(ids(pickStoryWords(due))).toEqual(['b1', 'b2', 'b3', 'b4'])
  })

  it(`mixes topics only when none has enough, and then takes just ${STORY_WORDS.min} words`, () => {
    const due = [
      at('review', inTopic('work', 'work1')),
      at('review', inTopic(null, 'loose1')),
      at('review', inTopic('food', 'food1')),
      at('review', inTopic(null, 'loose2')),
      at('review', inTopic('work', 'work2')),
      at('review', inTopic('food', 'food2')),
    ]
    expect(ids(pickStoryWords(due))).toEqual(['work1', 'loose1', 'food1', 'loose2'])
  })
})

describe('gradeBlank', () => {
  const affect = word('a', 'affect', 'verb')
  const effect = word('e', 'effect', 'noun')
  const keepUp = word('k', 'keep up with', 'phrasal-verb')

  it('is exact for the form the passage uses', () => {
    expect(gradeBlank('affected', affect, 'affected')).toBe('exact')
    expect(gradeBlank(' Kept up  with ', keepUp, 'kept up with')).toBe('exact')
  })

  it('counts a small spelling slip in the form as close', () => {
    expect(gradeBlank('afected', affect, 'affected')).toBe('close')
  })

  it('counts the word in another form as close: the word is known, the grammar slipped', () => {
    expect(gradeBlank('affect', affect, 'affected')).toBe('close')
    expect(gradeBlank('keep up with', keepUp, 'kept up with')).toBe('close')
  })

  it('is wrong for another word, and for nothing at all', () => {
    expect(gradeBlank('changed', affect, 'affected')).toBe('wrong')
    expect(gradeBlank('', affect, 'affected')).toBe('wrong')
  })

  it('never counts another word of the notebook as a slip', () => {
    expect(gradeBlank('effect', affect, 'affect', [affect, effect])).toBe('wrong')
  })
})

describe('blanksOf', () => {
  it('lists the gaps in order, each with its word, leaving out a gap whose word is unknown', () => {
    const affect = word('a', 'affect')
    const giddy = word('g', 'giddy')
    const blanks = blanksOf(
      {
        segments: [
          { type: 'text', text: 'It ' },
          { type: 'blank', wordId: 'g', answer: 'giddy' },
          { type: 'text', text: ' and ' },
          { type: 'blank', wordId: 'a', answer: 'affected' },
          { type: 'blank', wordId: 'gone', answer: 'gone' },
        ],
        questions: [],
      },
      [affect, giddy],
    )

    expect(blanks).toEqual([
      { segment: 1, word: giddy, answer: 'giddy' },
      { segment: 3, word: affect, answer: 'affected' },
    ])
  })
})
