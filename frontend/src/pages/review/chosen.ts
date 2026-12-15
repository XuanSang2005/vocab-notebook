import type { Question, Response } from './quiz.ts'

/**
 * The id of the learner's word that a wrong answer took for the asked one, or null.
 *
 * Only questions whose wrong options are the learner's own words can say this: in "pick the
 * word" and "pick the meaning" it is the option picked; in "true or false" it is the word
 * whose meaning was shown, when the learner said it belonged to the asked word. Sent with the
 * answer (`chosenWordId`), it lets the server find the pairs of words the learner mixes up.
 */
export function chosenWordId(question: Question, response: Response): string | null {
  switch (question.kind) {
    case 'choose-meaning':
    case 'choose-term': {
      if (response === question.word.id) return null
      const picked = question.options.find((option) => option.id === response)
      return picked ? picked.id : null
    }
    case 'true-false':
      return response === true && question.shown.id !== question.word.id ? question.shown.id : null
    default:
      return null
  }
}
