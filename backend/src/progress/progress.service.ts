import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, type Repository } from 'typeorm'
import { User } from '../auth/user.entity'
import { ReviewCard } from '../reviews/review-card.entity'
import { ReviewLog } from '../reviews/review-log.entity'
import { ReviewClock } from '../reviews/review-scheduler'
import { type ReviewStateName, stateName } from '../reviews/reviews.rules'
import { Topic } from '../topics/topic.entity'
import { Word } from '../words/word.entity'
import { addDays, type DayKey, dayKeyIn, daysBetween, daysEndingAt, weekStartOf } from './calendar'
import { harderFirst, isHard, PROGRESS_LIMITS, streaksOf, type WordRecord } from './progress.rules'
import type { HardWord, Progress, ProgressStats } from './progress.types'

/** One answer, with only what the progress API needs of it. */
type Answer = Pick<ReviewLog, 'wordId' | 'reviewedAt' | 'correct'>

/**
 * The learner's progress: the daily goal and the streak (GET /api/progress) and the
 * statistics page (GET /api/progress/stats). The controller calls this; it knows nothing of HTTP.
 *
 * Everything is worked out from `review_logs` (one row per answer), `review_cards` and
 * `words`; nothing is stored but the goal itself (`users.daily_goal`). The streak needs the
 * whole history, so every answer about the learner's words is read (three small columns
 * each): fine for one person's notebook. Move the counting into SQL if that ever grows too big.
 *
 * Ownership flows through the word, as in ReviewsService: the words are filtered by `userId`
 * (in `ownWords`), and answers and cards are only read for the ids of those words.
 */
@Injectable()
export class ProgressService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Word) private readonly words: Repository<Word>,
    @InjectRepository(Topic) private readonly topics: Repository<Topic>,
    @InjectRepository(ReviewCard) private readonly cards: Repository<ReviewCard>,
    @InjectRepository(ReviewLog) private readonly logs: Repository<ReviewLog>,
    private readonly clock: ReviewClock,
  ) {}

  /**
   * The goal, today's count, the streaks and the last 7 days. Days are the days of
   * `timeZone` (an IANA name), or of the server's time zone when it is left out.
   */
  async progress(userId: string, timeZone?: string): Promise<Progress> {
    const dayOf = dayKeyIn(timeZone)
    const today = dayOf(this.clock.now())
    const goal = await this.goalOf(userId)
    const words = await this.ownWords(userId)
    const reviewed = wordsReviewedPerDay(await this.answersAbout(words), dayOf)

    const doneDays = new Set<DayKey>()
    for (const [day, count] of reviewed) if (count >= goal) doneDays.add(day)
    const reviewedToday = reviewed.get(today) ?? 0

    return {
      goal,
      reviewedToday,
      todayDone: reviewedToday >= goal,
      ...streaksOf(doneDays, today),
      days: daysEndingAt(today, PROGRESS_LIMITS.recentDays).map((date) => ({
        date,
        reviewed: reviewed.get(date) ?? 0,
      })),
    }
  }

  /** Saves `userId`'s new daily goal (already checked by the DTO) and answers as `progress`. */
  async setGoal(userId: string, goal: number, timeZone?: string): Promise<Progress> {
    await this.users.update({ id: userId }, { dailyGoal: goal })
    return this.progress(userId, timeZone)
  }

  /** Everything the statistics page shows; see ProgressStats. Days as in `progress`. */
  async stats(userId: string, timeZone?: string): Promise<ProgressStats> {
    const dayOf = dayKeyIn(timeZone)
    const today = dayOf(this.clock.now())
    const words = await this.ownWords(userId)
    const answers = await this.answersAbout(words)
    const cards = await this.cardsOf(words)

    // The calendar: 12 whole weeks, Monday to Sunday, this week only up to today.
    const thisWeek = weekStartOf(today)
    const firstDay = addDays(thisWeek, -7 * (PROGRESS_LIMITS.statsWeeks - 1))
    const reviewed = wordsReviewedPerDay(answers, dayOf)
    const answered = new Map<DayKey, number>()
    for (const answer of answers) {
      const day = dayOf(answer.reviewedAt)
      answered.set(day, (answered.get(day) ?? 0) + 1)
    }

    const monthStart = addDays(today, -(PROGRESS_LIMITS.recentAccuracyDays - 1))
    const recent = answers.filter((answer) => dayOf(answer.reviewedAt) >= monthStart)

    const mastery: Record<ReviewStateName, number> = {
      new: 0,
      learning: 0,
      review: 0,
      relearning: 0,
    }
    for (const word of words) {
      const card = cards.get(word.id)
      mastery[card ? stateName(card.state) : 'new']++
    }

    const added = new Map<DayKey, number>()
    for (const word of words) {
      const week = weekStartOf(dayOf(word.createdAt))
      added.set(week, (added.get(week) ?? 0) + 1)
    }

    return {
      totals: {
        words: words.length,
        topics: await this.topics.count({ where: { userId } }),
        answers: answers.length,
      },
      days: daysBetween(firstDay, today).map((date) => ({
        date,
        reviewed: reviewed.get(date) ?? 0,
        answers: answered.get(date) ?? 0,
      })),
      accuracy: { overall: countRight(answers), last30Days: countRight(recent) },
      mastery,
      wordsAdded: Array.from({ length: PROGRESS_LIMITS.statsWeeks }, (_, index) => {
        const weekStart = addDays(firstDay, 7 * index)
        return { weekStart, added: added.get(weekStart) ?? 0 }
      }),
      hardest: hardestWords(words, answers, cards),
    }
  }

  // ---------------------------------------------------------------------------------------
  // Database reads. The words are filtered by `userId` here (ownWords); cards and answers
  // are only ever read for the ids of those words.
  // ---------------------------------------------------------------------------------------

  /** `userId`'s daily goal; the default when the row has none (it always has, in PostgreSQL). */
  private async goalOf(userId: string): Promise<number> {
    const user = await this.users.findOneBy({ id: userId })
    return user?.dailyGoal ?? PROGRESS_LIMITS.goalDefault
  }

  /** Every word of `userId`. */
  private ownWords(userId: string): Promise<Word[]> {
    return this.words.find({ where: { userId } })
  }

  /** Every answer about these words. */
  private async answersAbout(words: Word[]): Promise<Answer[]> {
    if (words.length === 0) return []
    return this.logs.find({
      select: { wordId: true, reviewedAt: true, correct: true },
      where: { wordId: In(words.map((word) => word.id)) },
    })
  }

  /** The cards of these words, by word id. Words never reviewed have none. */
  private async cardsOf(words: Word[]): Promise<Map<string, ReviewCard>> {
    if (words.length === 0) return new Map()
    const found = await this.cards.find({ where: { wordId: In(words.map((word) => word.id)) } })
    return new Map(found.map((card) => [card.wordId, card]))
  }
}

/** Day → how many different words were answered about that day. */
function wordsReviewedPerDay(
  answers: Answer[],
  dayOf: (time: Date) => DayKey,
): Map<DayKey, number> {
  const wordsByDay = new Map<DayKey, Set<string>>()
  for (const answer of answers) {
    const day = dayOf(answer.reviewedAt)
    const words = wordsByDay.get(day) ?? new Set<string>()
    words.add(answer.wordId)
    wordsByDay.set(day, words)
  }
  return new Map([...wordsByDay].map(([day, words]) => [day, words.size]))
}

/** How many answers there are and how many of them were right. */
function countRight(answers: Answer[]): { answers: number; correct: number } {
  return { answers: answers.length, correct: answers.filter((answer) => answer.correct).length }
}

/** The words that gave the most trouble, hardest first (see harderFirst), at most 5. */
function hardestWords(
  words: Word[],
  answers: Answer[],
  cards: Map<string, ReviewCard>,
): HardWord[] {
  const tally = new Map<string, { answers: number; correct: number }>()
  for (const answer of answers) {
    const counts = tally.get(answer.wordId) ?? { answers: 0, correct: 0 }
    counts.answers++
    if (answer.correct) counts.correct++
    tally.set(answer.wordId, counts)
  }

  return words
    .map((word): HardWord & WordRecord => ({
      id: word.id,
      term: word.term,
      meaning: word.meaning,
      lapses: cards.get(word.id)?.lapses ?? 0,
      ...(tally.get(word.id) ?? { answers: 0, correct: 0 }),
    }))
    .filter(isHard)
    .sort((a, b) => harderFirst(a, b) || a.term.localeCompare(b.term))
    .slice(0, PROGRESS_LIMITS.hardestCount)
}
