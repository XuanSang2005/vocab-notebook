/**
 * A word's key words (`focus`): the one to three words of a phrase a learner most needs to
 * remember ("meet" in "meet hygiene standards"). Review gaps ask only for these and leave the
 * rest of the phrase in the sentence. The server reads them with the very same functions, so
 * they live in @inkling/shared (shared/src/focus.ts); this file keeps the old import path.
 */
export { FOCUS_MAX_WORDS, focusInTerm, splitAtFocus, type TermAroundFocus } from '@inkling/shared'
