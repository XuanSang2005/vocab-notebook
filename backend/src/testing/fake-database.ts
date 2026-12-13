import { randomUUID } from 'node:crypto'
import { FindOperator, QueryFailedError } from 'typeorm'
import { User } from '../auth/user.entity'
import { ReviewCard } from '../reviews/review-card.entity'
import { ReviewLog } from '../reviews/review-log.entity'
import { Topic } from '../topics/topic.entity'
import { Word } from '../words/word.entity'

export const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** PostgreSQL raises an error when asked for an id that is not a uuid at all. */
function checkIsUuid(id: string): void {
  if (!UUID_SHAPE.test(id)) throw new Error(`invalid input syntax for type uuid: "${id}"`)
}

/**
 * The fake `topics` table. It has only the repository methods TopicsService, WordsService and
 * LibraryService call. Rows come back in the order they were inserted, because no order is asked for.
 */
class FakeTopicsRepository {
  constructor(private readonly database: FakeDatabase) {}

  create(fields: Partial<Topic>): Topic {
    return Object.assign(new Topic(), fields)
  }

  async find(options?: { where?: Partial<Record<keyof Topic, unknown>> }): Promise<Topic[]> {
    return this.database.topicRows
      .filter((row) => matchesWhere(row, options?.where))
      .map((row) => this.read(row))
  }

  /** Finds a topic by id, and by its owner when `userId` is given too. */
  async findOneBy(where: { id: string; userId?: string | null }): Promise<Topic | null> {
    checkIsUuid(where.id)
    const row = this.database.topicRows.find((candidate) => matchesWhere(candidate, where))
    return row ? this.read(row) : null
  }

  async existsBy(where: { id: string; userId?: string | null }): Promise<boolean> {
    const topic = await this.findOneBy(where)
    return topic !== null
  }

  async count(options?: { where?: Partial<Record<keyof Topic, unknown>> }): Promise<number> {
    return this.database.topicRows.filter((row) => matchesWhere(row, options?.where)).length
  }

  /** Changes `changes` in every row that matches `where`, like an UPDATE statement. */
  async update(
    where: Partial<Record<keyof Topic, unknown>>,
    changes: Partial<Topic>,
  ): Promise<void> {
    this.database.topicRows = this.database.topicRows.map((row) =>
      matchesWhere(row, where) ? Object.assign(this.copy(row), changes) : row,
    )
  }

  async save(topic: Topic): Promise<Topic> {
    this.checkNameIsUnique(topic)
    if (topic.id === undefined) {
      // A new row: the database makes up the id and the creation time.
      topic.id = randomUUID()
      topic.createdAt = this.database.nextCreatedAt()
      this.database.topicRows.push(this.copy(topic))
    } else {
      this.database.topicRows = this.database.topicRows.map((row) =>
        row.id === topic.id ? this.copy(topic) : row,
      )
    }
    return topic
  }

  async remove(topic: Topic): Promise<Topic> {
    this.database.topicRows = this.database.topicRows.filter((row) => row.id !== topic.id)
    // The foreign key on words.topic_id is ON DELETE SET NULL: the topic's words are kept.
    for (const word of this.database.wordRows) {
      if (word.topicId === topic.id) word.topicId = null
    }
    return topic
  }

  /**
   * The unique index on (user_id, lower(name)): the same error PostgreSQL raises for a user's
   * second "travel". As in PostgreSQL, rows without a user (null) never clash.
   */
  private checkNameIsUnique(topic: Topic): void {
    const clash = this.database.topicRows.find(
      (row) =>
        row.id !== topic.id &&
        row.userId != null &&
        row.userId === topic.userId &&
        row.name.toLowerCase() === topic.name.toLowerCase(),
    )
    if (!clash) return

    const driverError = new Error(
      'duplicate key value violates unique constraint "UQ_topics_user_lower_name"',
    )
    throw new QueryFailedError(
      'INSERT INTO "topics"',
      [],
      Object.assign(driverError, { code: '23505' }),
    )
  }

  /** A row as it is read from the table: a copy, with its words counted at this moment. */
  private read(row: Topic): Topic {
    const wordCount = this.database.wordRows.filter((word) => word.topicId === row.id).length
    return Object.assign(this.copy(row), { wordCount })
  }

  private copy(topic: Topic): Topic {
    return Object.assign(new Topic(), topic)
  }
}

/** The fake `words` table. It has only the repository methods WordsService and LibraryService call. */
class FakeWordsRepository {
  constructor(private readonly database: FakeDatabase) {}

  /** `Repository.manager`: WordsService opens its transactions on it (an import). */
  get manager(): FakeDatabase {
    return this.database
  }

  create(fields: Partial<Word>): Word {
    return Object.assign(new Word(), fields)
  }

  async find(options?: {
    where?: Partial<Record<keyof Word, unknown>>
    order?: { createdAt?: 'ASC' | 'DESC' }
    take?: number
  }): Promise<Word[]> {
    // Rows are stored in the order they were inserted; that is the order when the caller asks
    // for none. Asked for an order, they are sorted by `createdAt` (an import sets its own).
    const copies = this.database.wordRows
      .filter((row) => matchesWhere(row, options?.where))
      .map((row) => this.copy(row))
    if (options?.order?.createdAt) {
      copies.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    }
    if (options?.order?.createdAt === 'DESC') copies.reverse()
    return options?.take === undefined ? copies : copies.slice(0, options.take)
  }

  /** Finds a word by id, and by its owner when `userId` is given too. */
  async findOneBy(where: { id: string; userId?: string | null }): Promise<Word | null> {
    checkIsUuid(where.id)
    const row = this.database.wordRows.find((candidate) => matchesWhere(candidate, where))
    return row ? this.copy(row) : null
  }

  /** Changes `changes` in every row that matches `where`, like an UPDATE statement. */
  async update(where: Partial<Record<keyof Word, unknown>>, changes: Partial<Word>): Promise<void> {
    this.database.wordRows = this.database.wordRows.map((row) =>
      matchesWhere(row, where) ? Object.assign(this.copy(row), changes) : row,
    )
  }

  /** Saves one word, or a list of words in turn, as TypeORM's `save` does. */
  async save<T extends Word | Word[]>(words: T): Promise<T> {
    for (const word of Array.isArray(words) ? words : [words]) this.saveOne(word)
    return words
  }

  private saveOne(word: Word): void {
    if (word.id === undefined) {
      // A new row: the database makes up the id, and the creation time unless one was given.
      word.id = randomUUID()
      word.createdAt ??= this.database.nextCreatedAt()
      this.database.wordRows.push(this.copy(word))
    } else {
      this.database.wordRows = this.database.wordRows.map((row) =>
        row.id === word.id ? this.copy(word) : row,
      )
    }
  }

  async remove(word: Word): Promise<Word> {
    this.database.wordRows = this.database.wordRows.filter((row) => row.id !== word.id)
    // The foreign keys from review_cards and review_logs are ON DELETE CASCADE.
    this.database.reviewCardRows = this.database.reviewCardRows.filter(
      (row) => row.wordId !== word.id,
    )
    this.database.reviewLogRows = this.database.reviewLogRows.filter(
      (row) => row.wordId !== word.id,
    )
    return word
  }

  private copy(word: Word): Word {
    return Object.assign(new Word(), word, { tags: [...word.tags] })
  }
}

/** The fake `users` table. It has only the repository methods AuthService and ProgressService call. */
class FakeUsersRepository {
  constructor(private readonly database: FakeDatabase) {}

  /** `Repository.manager`: AuthService opens its transactions on it. */
  get manager(): FakeDatabase {
    return this.database
  }

  async count(): Promise<number> {
    return this.database.userRows.length
  }

  create(fields: Partial<User>): User {
    return Object.assign(new User(), fields)
  }

  /** Finds a user by id, or by the pair (provider, providerId). */
  async findOneBy(
    where: Partial<Pick<User, 'id' | 'provider' | 'providerId'>>,
  ): Promise<User | null> {
    if (where.id !== undefined) checkIsUuid(where.id)
    const row = this.database.userRows.find((candidate) =>
      Object.entries(where).every(([field, value]) => candidate[field as keyof User] === value),
    )
    return row ? Object.assign(new User(), row) : null
  }

  async save(user: User): Promise<User> {
    if (user.id === undefined) {
      // A new row: the database makes up the id and the creation time.
      user.id = randomUUID()
      user.createdAt = this.database.nextCreatedAt()
      this.database.userRows.push(Object.assign(new User(), user))
    } else {
      this.database.userRows = this.database.userRows.map((row) =>
        row.id === user.id ? Object.assign(new User(), user) : row,
      )
    }
    return user
  }

  /** Changes `changes` in the user whose id is `where.id`, like an UPDATE statement. */
  async update(where: { id: string }, changes: Partial<User>): Promise<void> {
    checkIsUuid(where.id)
    this.database.userRows = this.database.userRows.map((row) =>
      row.id === where.id ? Object.assign(new User(), row, changes) : row,
    )
  }
}

/**
 * True when `row` matches a TypeORM `where`: each field equals the value, or passes the
 * operator. A field set to undefined is ignored, as TypeORM does. Only the operators the
 * services use are known: In, MoreThanOrEqual and IsNull.
 */
function matchesWhere<T extends object>(
  row: T,
  where: Partial<Record<keyof T, unknown>> = {},
): boolean {
  return Object.entries(where).every(([field, condition]) => {
    const value = row[field as keyof T] as unknown
    // TypeORM 1 refuses an undefined value in a where condition (it would otherwise match
    // every row), so the fake refuses it too: leave the property out instead.
    if (condition === undefined) {
      throw new Error(`Undefined value encountered in property '${field}' of a where condition.`)
    }
    if (!(condition instanceof FindOperator)) return value === condition
    if (condition.type === 'isNull') return value === null || value === undefined
    if (condition.type === 'in') return (condition.value as unknown[]).includes(value)
    if (condition.type === 'moreThanOrEqual') return (value as Date) >= (condition.value as Date)
    throw new Error(`The fake database does not know the operator ${condition.type}.`)
  })
}

/** The fake `review_cards` table. It has only the repository methods ReviewsService calls. */
class FakeReviewCardsRepository {
  constructor(private readonly database: FakeDatabase) {}

  create(fields: Partial<ReviewCard>): ReviewCard {
    return Object.assign(new ReviewCard(), fields)
  }

  /** `lock` is accepted and ignored: the fake has one caller at a time. */
  async find(options?: {
    where?: Partial<Record<keyof ReviewCard, unknown>>
  }): Promise<ReviewCard[]> {
    return this.database.reviewCardRows
      .filter((row) => matchesWhere(row, options?.where))
      .map((row) => this.copy(row))
  }

  /** Inserts or updates by the primary key, word_id. A card for a missing word breaks the foreign key. */
  async save(cards: ReviewCard[]): Promise<ReviewCard[]> {
    for (const card of cards) {
      if (!this.database.wordRows.some((word) => word.id === card.wordId)) {
        throw new Error('insert or update on table "review_cards" violates foreign key constraint')
      }
      const others = this.database.reviewCardRows.filter((row) => row.wordId !== card.wordId)
      this.database.reviewCardRows = [...others, this.copy(card)]
    }
    return cards
  }

  private copy(card: ReviewCard): ReviewCard {
    return Object.assign(new ReviewCard(), card)
  }
}

/** The fake `review_logs` table. It has only the repository methods ReviewsService calls. */
class FakeReviewLogsRepository {
  constructor(private readonly database: FakeDatabase) {}

  create(fields: Partial<ReviewLog>): ReviewLog {
    return Object.assign(new ReviewLog(), fields)
  }

  /** `select` is accepted and ignored: whole rows come back. */
  async find(options?: {
    where?: Partial<Record<keyof ReviewLog, unknown>>
  }): Promise<ReviewLog[]> {
    return this.database.reviewLogRows
      .filter((row) => matchesWhere(row, options?.where))
      .map((row) => Object.assign(new ReviewLog(), row))
  }

  async save(logs: ReviewLog[]): Promise<ReviewLog[]> {
    for (const log of logs) {
      // A new row: the database makes up the id, and reviewed_at defaults to now().
      log.id = randomUUID()
      log.reviewedAt ??= new Date()
      this.database.reviewLogRows.push(Object.assign(new ReviewLog(), log))
    }
    return logs
  }
}

/**
 * A fake database kept in memory, so the specs need no running PostgreSQL.
 * `topics`, `words` and `users` are given to the services in place of the TypeORM repositories.
 *
 * It copies PostgreSQL where the difference would hide a bug: rows come back unordered unless
 * an order is asked for, an id that is not a uuid is an error, a row changes only when it is
 * saved, one user's two topics cannot have the same name, a topic's `wordCount` is counted
 * when the topic is read, and deleting a topic sets the `topicId` of its words to null.
 */
export class FakeDatabase {
  topicRows: Topic[] = []
  wordRows: Word[] = []
  userRows: User[] = []
  reviewCardRows: ReviewCard[] = []
  reviewLogRows: ReviewLog[] = []

  readonly topics = new FakeTopicsRepository(this)
  readonly words = new FakeWordsRepository(this)
  readonly users = new FakeUsersRepository(this)
  readonly reviewCards = new FakeReviewCardsRepository(this)
  readonly reviewLogs = new FakeReviewLogsRepository(this)

  /**
   * Stands in for TypeORM's `DataSource.transaction` (give the FakeDatabase as the DataSource):
   * `work` gets the database itself as its EntityManager. When `work` throws, the tables
   * written inside a transaction go back to how they were: the review tables, and `users`,
   * `words` and `topics` (a new user claiming the rows that belong to nobody).
   */
  async transaction<T>(work: (manager: FakeDatabase) => Promise<T>): Promise<T> {
    const cards = [...this.reviewCardRows]
    const logs = [...this.reviewLogRows]
    const users = [...this.userRows]
    const words = [...this.wordRows]
    const topics = [...this.topicRows]
    try {
      return await work(this)
    } catch (error) {
      this.reviewCardRows = cards
      this.reviewLogRows = logs
      this.userRows = users
      this.wordRows = words
      this.topicRows = topics
      throw error
    }
  }

  /**
   * Puts a user straight into the `users` table, as if they had signed in with Google, and
   * returns them. For specs that need someone to own words and topics.
   */
  addUser(fields: Partial<User> = {}): User {
    const user = Object.assign(new User(), {
      id: randomUUID(),
      provider: 'google',
      providerId: randomUUID(),
      name: 'Ada Lovelace',
      email: null,
      avatarUrl: null,
      passwordHash: null,
      dailyGoal: 10,
      createdAt: this.nextCreatedAt(),
      ...fields,
    } satisfies User)
    this.userRows.push(Object.assign(new User(), user))
    return user
  }

  /** Stands in for `EntityManager.getRepository`, inside a transaction. */
  getRepository(entity: unknown): unknown {
    const repositories = new Map<unknown, unknown>([
      [Topic, this.topics],
      [Word, this.words],
      [User, this.users],
      [ReviewCard, this.reviewCards],
      [ReviewLog, this.reviewLogs],
    ])
    if (!repositories.has(entity)) throw new Error('The fake database has no such table.')
    return repositories.get(entity)
  }

  private createdAt = Date.parse('2026-01-01T00:00:00.000Z')

  /** Each new row is one second newer than the one before, so "newest first" is unambiguous. */
  nextCreatedAt(): Date {
    const now = new Date(this.createdAt)
    this.createdAt += 1000
    return now
  }
}
