/**
 * Words the learner mixes up, and Penny's card telling the two apart, as the API sends them.
 * Shared with the server in @inkling/shared (shared/src/confusion.ts); this file keeps the old
 * import path.
 */
export {
  type ComparisonExample,
  type ConfusablePair,
  CONFUSION_LIMITS,
  PAIR_KIND,
  type WordComparison,
} from '@inkling/shared'
