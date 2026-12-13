import { beforeEach, describe, expect, it } from 'vitest'
import { clearKeptReviews, dropKeptReview, keepReview, keptReview, MAX_AGE_MS } from './resume.ts'

beforeEach(() => {
  clearKeptReviews()
})

describe('the review in progress', () => {
  it('is kept per scope, for the tab', () => {
    keepReview('', { step: 1 }, 1000)
    keepReview('t1', { step: 2 }, 1000)

    expect(keptReview('', 2000)).toEqual({ step: 1 })
    expect(keptReview('t1', 2000)).toEqual({ step: 2 })
    expect(keptReview('unsorted', 2000)).toBeNull()
    expect(JSON.parse(window.sessionStorage.getItem('inkling:review-in-progress')!)).toEqual({
      '': { savedAt: 1000, review: { step: 1 } },
      t1: { savedAt: 1000, review: { step: 2 } },
    })
  })

  it('is not taken up once it is older than the limit', () => {
    keepReview('', { step: 1 }, 0)

    expect(keptReview('', MAX_AGE_MS)).toEqual({ step: 1 })
    expect(keptReview('', MAX_AGE_MS + 1)).toBeNull()
  })

  it('is dropped once over, and everything is cleared on sign-out', () => {
    keepReview('', { step: 1 })
    keepReview('t1', { step: 2 })

    dropKeptReview('')
    expect(keptReview('')).toBeNull()
    expect(keptReview('t1')).toEqual({ step: 2 })

    clearKeptReviews()
    expect(keptReview('t1')).toBeNull()
    expect(window.sessionStorage.getItem('inkling:review-in-progress')).toBeNull()
  })

  it('reads storage it cannot understand as nothing kept', () => {
    window.sessionStorage.setItem('inkling:review-in-progress', 'not json')
    expect(keptReview('')).toBeNull()

    window.sessionStorage.setItem('inkling:review-in-progress', '[1, 2]')
    expect(keptReview('')).toBeNull()
  })
})
