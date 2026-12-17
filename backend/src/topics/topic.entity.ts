import type { TopicColor } from '@inkling/shared'
import {
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  Index,
  PrimaryColumn,
  VirtualColumn,
} from 'typeorm'
import { User } from '../auth/user.entity'

/**
 * A group of words that belong together, for example "Travel". A row of the `topics` table.
 *
 * The API returns this object as it is, so the property names here are the JSON field names:
 * `{ id, name, color, description, sharedBy, publishedAt, wordCount, createdAt }`.
 * `userId` is left out of the JSON (see toJSON).
 *
 * The table itself is created by the migration in `database/migrations/`; keep the two in step.
 */
@Entity('topics')
// One user cannot have two topics with the same name, ignoring case: the migration puts a
// unique index on (user_id, lower(name)). TypeORM cannot describe an index on an expression,
// so this line only tells `migration:generate` that the index is meant to be there and must
// be left alone. Two users may each have a "Travel".
@Index('UQ_topics_user_lower_name', { synchronize: false })
export class Topic {
  /** A uuid that PostgreSQL makes up when the row is inserted. */
  @PrimaryColumn({ type: 'uuid', default: () => 'gen_random_uuid()' })
  id: string

  /**
   * The user whose topic this is. Only they can see or change it (the library shows it to
   * everyone once it is shared). Deleting the user deletes their topics (ON DELETE CASCADE).
   * Null only for topics from before there were accounts, which nobody sees until the first
   * user claims them (see AuthService).
   */
  @Index()
  @ForeignKey(() => User, { onDelete: 'CASCADE' })
  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null

  @Column({ type: 'varchar', length: 40 })
  name: string

  @Column({ type: 'varchar', length: 10 })
  color: TopicColor

  /**
   * What the topic is about, for readers of the library. Null when nothing was written.
   * Kept when the topic leaves the library, so sharing it again starts from the same text.
   */
  @Column({ type: 'varchar', length: 200, nullable: true })
  description: string | null

  /** The name shown as "Shared by …" in the library. Null when the sharer gave none. */
  @Column({ name: 'shared_by', type: 'varchar', length: 40, nullable: true })
  sharedBy: string | null

  /**
   * When the topic was put in the library, where anyone can read it and its words.
   * Null while it is private. Sent to the client as an ISO 8601 string.
   */
  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date | null

  /**
   * How many words have this topic. Not a column of the table: PostgreSQL counts the words
   * each time a topic is read, so the number is always up to date.
   */
  @VirtualColumn({
    type: 'int',
    query: (topic) => `SELECT COUNT(*)::int FROM "words" WHERE "topic_id" = ${topic}."id"`,
  })
  wordCount: number

  /** When the row was inserted; set by PostgreSQL. Sent to the client as an ISO 8601 string. */
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date

  /** The JSON the API sends: every field but `userId`, which only the server needs. */
  toJSON(): Omit<Topic, 'userId' | 'toJSON'> {
    const { userId: _userId, ...fields } = this
    return fields
  }
}
