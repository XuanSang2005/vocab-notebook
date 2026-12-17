import { REVIEW_LIMITS } from '@inkling/shared'
import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { State } from 'ts-fsrs'
import { DataSource, In, IsNull, MoreThanOrEqual, type Repository } from 'typeorm'
import { Word } from '../words/word.entity'
import type {
  DueQueryDto,
  MasteryQueryDto,
  MissedQueryDto,
  ReviewQueryDto,
} from './dto/review-query.dto'
import type { QuizAnswerDto, RecordAnswersDto } from './dto/record-answers.dto'
import { ReviewCard } from './review-card.entity'
import { ReviewLog } from './review-log.entity'
import { masteryLevel, UNSORTED } from './mastery'
import { ReviewClock, type ReviewCardFields, ReviewScheduler } from './review-scheduler'
import { ratingFor, REVIEW_MESSAGES, stateName } from './reviews.rules'
import type {
  DueItem,
  MasteryMap,
  MissedWord,
  ReviewResult,
  ReviewStatus,
  ReviewSummary,
} from './reviews.types'

/** A word with its review card, or null when it was never reviewed. */
interface DeckEntry {
  word: Word
  card: ReviewCard | null
}

/** An answer with the time it counts at. */
interface TimedAnswer {
  answer: QuizAnswerDto
  time: Date
}

/**
 * Spaced repetition: which words to study now, how the learner is doing today, and what the
 * quiz answers do to each word's FSRS card. The controller calls this; it knows nothing of HTTP.
 *
 * Ownership flows through the word: a card and its logs belong to whoever owns the word.
 * Every read of the database is in the "Database reads" section at the end of this class;
 * the words are filtered by `userId` there and nowhere else.
 */
@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(Word) private readonly words: Repository<Word>,
    @InjectRepository(ReviewCard) private readonly cards: Repository<ReviewCard>,
    @InjectRepository(ReviewLog) private readonly logs: Repository<ReviewLog>,
    private readonly dataSource: DataSource,
    private readonly scheduler: ReviewScheduler,
    private readonly clock: ReviewClock,
  ) {}

  /**
   * The words to study now: first the reviewed words that are due (the most overdue first),
   * then words never reviewed (the oldest first), at most `limit` (default 20) in all.
   * Only `userId`'s words.
   */
  async findDue(userId: string, query: DueQueryDto): Promise<DueItem[]> {
    const now = this.clock.now()
    const limit = query.limit ?? REVIEW_LIMITS.dueDefault
    const deck = await this.loadDeck(this.words, this.cards, userId, query.topic)

    const due = deck
      .filter((entry) => entry.card !== null && entry.card.due <= now)
      .sort(
        (a, b) =>
          a.card!.due.getTime() - b.card!.due.getTime() ||
          a.word.createdAt.getTime() - b.word.createdAt.getTime(),
      )
    // loadDeck gives the words oldest first.
    const fresh = deck.filter((entry) => entry.card === null)

    return [...due, ...fresh]
      .slice(0, limit)
      .map(({ word, card }) => ({ word, review: statusOf(card) }))
  }

  /**
   * The words answered wrongly at least once in the last `days` days (7 when left out), the
   * most missed first and, among those, the most recently missed first. Of one topic, of no
   * topic (`unsorted`), or of the whole notebook. Only `userId`'s words.
   */
  async missed(userId: string, query: MissedQueryDto): Promise<MissedWord[]> {
    const since = new Date(
      this.clock.now().getTime() - (query.days ?? REVIEW_LIMITS.missedDaysDefault) * DAY_MS,
    )
    const topicId = query.topic === UNSORTED ? null : query.topic
    const deck = await this.loadDeck(this.words, this.cards, userId, topicId)
    const misses = await this.findMissesSince(
      deck.map((entry) => entry.word.id),
      since,
    )

    const tally = new Map<string, { misses: number; lastMissedAt: Date }>()
    for (const log of misses) {
      const seen = tally.get(log.wordId)
      if (!seen) tally.set(log.wordId, { misses: 1, lastMissedAt: log.reviewedAt })
      else {
        seen.misses++
        if (log.reviewedAt > seen.lastMissedAt) seen.lastMissedAt = log.reviewedAt
      }
    }

    return deck
      .flatMap(({ word, card }) => {
        const seen = tally.get(word.id)
        return seen ? [{ word, review: statusOf(card), ...seen }] : []
      })
      .sort((a, b) => b.misses - a.misses || b.lastMissedAt.getTime() - a.lastMissedAt.getTime())
  }

  /**
   * Counts for the review page. "Today" is the server's local calendar day: from midnight
   * to 23:59:59.999 in the time zone the server runs in. Only `userId`'s words count.
   */
  async summary(userId: string, query: ReviewQueryDto): Promise<ReviewSummary> {
    const now = this.clock.now()
    const startOfToday = new Date(now)
    startOfToday.setHours(0, 0, 0, 0)
    const endOfToday = new Date(now)
    endOfToday.setHours(23, 59, 59, 999)

    const deck = await this.loadDeck(this.words, this.cards, userId, query.topic)
    const cards = deck.flatMap((entry) => (entry.card ? [entry.card] : []))
    const ahead = cards.filter((card) => card.due > now).map((card) => card.due.getTime())

    return {
      dueNow: cards.filter((card) => card.due <= now).length,
      dueToday: cards.filter((card) => card.due <= endOfToday).length,
      newCount: deck.length - cards.length,
      reviewedToday: await this.countWordsReviewedSince(
        deck.map((entry) => entry.word.id),
        startOfToday,
      ),
      nextDueAt: ahead.length > 0 ? new Date(Math.min(...ahead)) : null,
    }
  }

  /**
   * How well each of `userId`'s words is known (see mastery.ts), keyed by the word's id:
   * every word of the topic, of no topic (`unsorted`), or of the whole notebook. A word never
   * reviewed is in it too, as `new`. Reads the words and their cards once each, whatever the
   * number of words.
   */
  async mastery(userId: string, query: MasteryQueryDto): Promise<MasteryMap> {
    const topicId = query.topic === UNSORTED ? null : query.topic
    const deck = await this.loadDeck(this.words, this.cards, userId, topicId)

    const map: MasteryMap = {}
    for (const { word, card } of deck) {
      map[word.id] = {
        level: masteryLevel(card),
        due: card?.due ?? null,
        lapses: card?.lapses ?? 0,
      }
    }
    return map
  }

  /**
   * Applies FSRS to every answer and saves the cards and the history in one transaction:
   * either all of it is saved or none.
   *
   * Several answers about the same word are applied one after the other, in the order they
   * were given (by `answeredAt`, then by their place in the list). Each one moves the card on,
   * as it would have if it had been sent alone; FSRS's short-term (learning step) rules are
   * made for several answers on the same day. Every answer is kept in review_logs.
   *
   * Throws NotFoundException (404) when any `wordId` is not the id of one of `userId`'s words
   * (no word at all, or another user's); then nothing is saved. Answers about other words are not lost silently: the client learns at once.
   *
   * Answers with each word's card after all its answers: one entry per word, in the order
   * of each word's first answer.
   */
  async record(userId: string, body: RecordAnswersDto): Promise<ReviewResult[]> {
    const now = this.clock.now()
    const answers = inOrderGiven(body.answers, now)
    const wordIds = [...new Set(answers.map(({ answer }) => answer.wordId))]

    return this.dataSource.transaction(async (manager) => {
      const words = manager.getRepository(Word)
      const cardsTable = manager.getRepository(ReviewCard)
      const logsTable = manager.getRepository(ReviewLog)

      if (!(await this.allWordsExist(words, userId, wordIds))) {
        throw new NotFoundException(REVIEW_MESSAGES.wordNotFound)
      }

      const picked = await this.ownWordIds(
        words,
        userId,
        answers.flatMap(({ answer }) => (answer.chosenWordId ? [answer.chosenWordId] : [])),
      )

      const cards = new Map<string, ReviewCardFields>()
      for (const card of await this.findCards(cardsTable, wordIds, true)) {
        cards.set(card.wordId, card)
      }

      const newLogs: ReviewLog[] = []
      for (const { answer, time } of answers) {
        const before = cards.get(answer.wordId) ?? null
        // ts-fsrs cannot go back in time: an answer older than the card's last review
        // (sent late from another device) counts as given at that last review.
        const reviewTime = before?.lastReview && before.lastReview > time ? before.lastReview : time
        const rating = ratingFor(answer)
        const after = await this.scheduler.review(answer.wordId, before, rating, reviewTime)
        cards.set(answer.wordId, after)

        newLogs.push(
          logsTable.create({
            wordId: answer.wordId,
            rating,
            kind: answer.kind,
            correct: answer.correct,
            chosenWordId: mixedUpWith(answer, picked),
            ms: answer.ms ?? null,
            stateBefore: before?.state ?? State.New,
            dueBefore: before?.due ?? null,
            stabilityAfter: after.stability,
            difficultyAfter: after.difficulty,
            reviewedAt: reviewTime,
          }),
        )
      }

      await cardsTable.save(wordIds.map((wordId) => cardsTable.create(cards.get(wordId)!)))
      await logsTable.save(newLogs)

      return wordIds.map((wordId) => {
        const card = cards.get(wordId)!
        return { wordId, due: card.due, state: stateName(card.state) }
      })
    })
  }

  // ---------------------------------------------------------------------------------------
  // Database reads. The words are filtered by `userId` here (loadDeck, allWordsExist,
  // ownWordIds); cards and logs are only ever read for word ids that came from them.
  // ---------------------------------------------------------------------------------------

  /**
   * `userId`'s words, oldest first, each with its card or null: the words of one topic
   * (`topicId`), of no topic (null), or all of them (undefined).
   */
  private async loadDeck(
    words: Repository<Word>,
    cards: Repository<ReviewCard>,
    userId: string,
    topicId: string | null | undefined,
  ): Promise<DeckEntry[]> {
    const found = await words.find({
      // TypeORM refuses `topicId: undefined`, so "all topics" leaves the property out.
      where: topicId === undefined ? { userId } : { userId, topicId: topicId ?? IsNull() },
      order: { createdAt: 'ASC' },
    })
    const byWord = new Map<string, ReviewCard>()
    const ids = found.map((word) => word.id)
    for (const card of await this.findCards(cards, ids, false)) byWord.set(card.wordId, card)
    return found.map((word) => ({ word, card: byWord.get(word.id) ?? null }))
  }

  /** The cards of these words. `forUpdate` locks them until the transaction ends. */
  private async findCards(
    cards: Repository<ReviewCard>,
    wordIds: string[],
    forUpdate: boolean,
  ): Promise<ReviewCard[]> {
    if (wordIds.length === 0) return []
    return cards.find({
      where: { wordId: In(wordIds) },
      ...(forUpdate ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    })
  }

  /** True when every id is the id of one of `userId`'s words. */
  private async allWordsExist(
    words: Repository<Word>,
    userId: string,
    wordIds: string[],
  ): Promise<boolean> {
    const found = await Promise.all(wordIds.map((id) => words.findOneBy({ id, userId })))
    return found.every((word) => word !== null)
  }

  /** Those of `wordIds` that are ids of `userId`'s words. */
  private async ownWordIds(
    words: Repository<Word>,
    userId: string,
    wordIds: string[],
  ): Promise<Set<string>> {
    if (wordIds.length === 0) return new Set()
    const found = await words.find({ where: { userId, id: In([...new Set(wordIds)]) } })
    return new Set(found.map((word) => word.id))
  }

  /** The wrong answers about these words since `since`. */
  private async findMissesSince(wordIds: string[], since: Date): Promise<ReviewLog[]> {
    if (wordIds.length === 0) return []
    return this.logs.find({
      select: { wordId: true, reviewedAt: true },
      where: { wordId: In(wordIds), correct: false, reviewedAt: MoreThanOrEqual(since) },
    })
  }

  /** How many of these words have at least one answer since `since`. */
  private async countWordsReviewedSince(wordIds: string[], since: Date): Promise<number> {
    if (wordIds.length === 0) return 0
    const logs = await this.logs.find({
      select: { wordId: true },
      where: { wordId: In(wordIds), reviewedAt: MoreThanOrEqual(since) },
    })
    return new Set(logs.map((log) => log.wordId)).size
  }
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Where a word stands, from its card; a word never reviewed is `new`. */
function statusOf(card: ReviewCard | null): ReviewStatus {
  return card
    ? { due: card.due, state: stateName(card.state), reps: card.reps, lapses: card.lapses }
    : { due: null, state: 'new', reps: 0, lapses: 0 }
}

/**
 * The word the learner took this one for, worth keeping: only on a wrong answer, never the
 * word itself, and only one of the learner's own words (`own`). Otherwise null.
 */
function mixedUpWith(answer: QuizAnswerDto, own: Set<string>): string | null {
  const chosen = answer.chosenWordId
  if (answer.correct || !chosen || chosen === answer.wordId || !own.has(chosen)) return null
  return chosen
}

/**
 * The answers in the order they were given, each with the time it counts at: its `answeredAt`,
 * or `now` when it has none or when that is in the future. Answers at the same time keep
 * their place in the list.
 */
function inOrderGiven(answers: QuizAnswerDto[], now: Date): TimedAnswer[] {
  return answers
    .map((answer) => {
      const sent = answer.answeredAt ? new Date(answer.answeredAt) : now
      return { answer, time: sent > now ? now : sent }
    })
    .sort((a, b) => a.time.getTime() - b.time.getTime())
}
