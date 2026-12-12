import { State } from 'ts-fsrs'
import { MASTERED_STABILITY_DAYS, masteryLevel } from './mastery'

describe('masteryLevel (how well a word is known)', () => {
  const cases: Array<
    [description: string, card: Parameters<typeof masteryLevel>[0], level: string]
  > = [
    ['never reviewed (no card)', null, 'new'],
    ['a card still in the New state', { state: State.New, stability: 0 }, 'new'],
    ['on the learning steps', { state: State.Learning, stability: 2 }, 'learning'],
    [
      'forgotten and relearning, even with a high stability',
      { state: State.Relearning, stability: 40 },
      'learning',
    ],
    ['learned, stability of a few days', { state: State.Review, stability: 4 }, 'familiar'],
    [
      'learned, stability just under the line',
      { state: State.Review, stability: MASTERED_STABILITY_DAYS - 0.01 },
      'familiar',
    ],
    [
      'learned, stability exactly on the line',
      { state: State.Review, stability: MASTERED_STABILITY_DAYS },
      'mastered',
    ],
    ['learned, stability of months', { state: State.Review, stability: 120 }, 'mastered'],
  ]

  it.each(cases)('%s', (_description, card, level) => {
    expect(masteryLevel(card)).toBe(level)
  })
})
