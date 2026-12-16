import { NotePaper } from '../../components/NotePaper.tsx'
import { quietButton } from '../../components/styles.ts'
import { TOPIC_TONES, type Topic } from '../../types/topic.ts'
import type { Word } from '../../types/word.ts'
import { TASKS } from './card.ts'
import { QuestionCard, sheetFrame, type Outcome } from './QuestionCard.tsx'
import type { Question } from './quiz.ts'
import { SentenceCard } from './SentenceCard.tsx'

interface ReviewCardProps {
  question: Question
  topic?: Topic
  pool?: Word[]
  focusOnMount: boolean
  lastCard: boolean
  onNext: (outcome: Outcome) => void
  /** For a question Penny is still writing: ask about the word another way instead. */
  onSkipPending: () => void
}

/**
 * The card for the question on screen: a sentence for Penny to grade, a question Penny is
 * still writing, or any other question. Give each its own `key`, as for `QuestionCard`.
 */
export function ReviewCard({ question, onSkipPending, ...props }: ReviewCardProps) {
  if (question.kind === 'pending') {
    return <PendingCard topic={props.topic} onSkip={onSkipPending} />
  }
  if (
    question.kind === 'translate' ||
    question.kind === 'write-sentence' ||
    question.kind === 'answer-question'
  ) {
    return <SentenceCard question={question} {...props} />
  }
  return <QuestionCard question={question} {...props} />
}

/**
 * Shown while Penny writes the question on screen. It turns into the question by itself; the
 * learner can also have the word asked another way at once.
 */
function PendingCard({ topic, onSkip }: { topic?: Topic; onSkip: () => void }) {
  return (
    <NotePaper
      size="page"
      tone={topic ? TOPIC_TONES[topic.color] : 'bg-white'}
      className={`py-9 pr-5 sm:pr-8 md:py-12 md:pr-12 ${sheetFrame}`}
    >
      <p className="font-hand text-xl leading-none text-grape">{TASKS.pending}</p>
      <p role="status" className="mt-5 text-ink/80">
        Penny is writing a question about this word…
      </p>
      <div aria-hidden>
        <div className="mt-5 h-10 w-3/4 animate-pulse rounded-2xl bg-ink/10" />
        <div className="mt-8 h-12 w-full animate-pulse rounded-2xl bg-ink/10" />
        <div className="mt-3 h-12 w-full animate-pulse rounded-2xl bg-ink/10" />
      </div>
      <button type="button" onClick={onSkip} className={`${quietButton} mt-6 min-h-11`}>
        Ask me another way
      </button>
    </NotePaper>
  )
}
