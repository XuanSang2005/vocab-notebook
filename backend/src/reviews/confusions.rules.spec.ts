import { CONFUSION_LIMITS } from '@inkling/shared'
import { rankConfusions, type Mixup } from './confusions.rules'

const AT = Date.parse('2026-03-10T12:00:00.000Z')
const MINUTE = 60_000

/** A wrong answer about `asked` that picked `chosen`, `minutesAgo` before AT. */
const mixup = (asked: string, chosen: string, minutesAgo = 0): Mixup => ({
  wordId: asked,
  chosenWordId: chosen,
  reviewedAt: new Date(AT - minutesAgo * MINUTE),
})

describe('rankConfusions (which pairs of words the learner mixes up)', () => {
  it('needs at least two mix-ups of the same pair', () => {
    expect(CONFUSION_LIMITS.minTimes).toBe(2)
    expect(rankConfusions([mixup('effect', 'affect')])).toEqual([])
    expect(rankConfusions([mixup('effect', 'affect'), mixup('effect', 'cause')])).toEqual([])
  })

  it('counts both directions as the same pair', () => {
    const pairs = rankConfusions([mixup('effect', 'affect', 5), mixup('affect', 'effect', 1)])

    expect(pairs).toHaveLength(1)
    expect(pairs[0]).toMatchObject({ times: 2, lastConfusedAt: new Date(AT - MINUTE) })
  })

  it('puts first the word that was asked more often (the one the learner cannot pin down)', () => {
    const pairs = rankConfusions([
      mixup('affect', 'effect'),
      mixup('effect', 'affect'),
      mixup('effect', 'affect'),
    ])
    expect(pairs[0]!.wordIds).toEqual(['effect', 'affect'])
  })

  it('gives the same order for a tie whatever order the answers came in', () => {
    const one = rankConfusions([mixup('b', 'a'), mixup('a', 'b')])
    const other = rankConfusions([mixup('a', 'b'), mixup('b', 'a')])
    expect(one[0]!.wordIds).toEqual(['a', 'b'])
    expect(other[0]!.wordIds).toEqual(['a', 'b'])
  })

  it('ranks the most confused first, then the most recent', () => {
    const pairs = rankConfusions([
      ...[1, 2].map((ago) => mixup('lie', 'lay', ago + 100)),
      ...[1, 2, 3].map((ago) => mixup('effect', 'affect', ago + 500)),
      ...[1, 2].map((ago) => mixup('borrow', 'lend', ago)),
    ])

    expect(pairs.map((pair) => pair.wordIds)).toEqual([
      ['effect', 'affect'],
      ['borrow', 'lend'],
      ['lie', 'lay'],
    ])
    expect(pairs.map((pair) => pair.times)).toEqual([3, 2, 2])
  })

  it('ignores a pick of the word itself', () => {
    expect(rankConfusions([mixup('effect', 'effect'), mixup('effect', 'effect')])).toEqual([])
  })

  it('gives at most the limit', () => {
    const many = Array.from({ length: CONFUSION_LIMITS.pairsMax + 3 }, (_, index) => [
      mixup(`w${index}`, `v${index}`),
      mixup(`w${index}`, `v${index}`),
    ]).flat()
    expect(rankConfusions(many)).toHaveLength(CONFUSION_LIMITS.pairsMax)
  })
})
