import type { PartOfSpeech } from '@inkling/shared'
import { Column, CreateDateColumn, Entity, ForeignKey, Index, PrimaryColumn } from 'typeorm'
import { User } from '../auth/user.entity'
import { Topic } from '../topics/topic.entity'

/**
 * One vocabulary entry the user has noted. A row of the `words` table.
 *
 * The API returns this object as it is, so the property names here are the JSON field names:
 * `{ id, term, meaning, example, ipa, partOfSpeech, notes, focus, tags, topicId, createdAt }`.
 * `userId` is left out of the JSON (see toJSON).
 *
 * The table itself is created by the migration in `database/migrations/`; keep the two in step.
 */
@Entity('words')
export class Word {
  /** A uuid that PostgreSQL makes up when the row is inserted. */
  @PrimaryColumn({ type: 'uuid', default: () => 'gen_random_uuid()' })
  id: string

  @Column({ type: 'varchar', length: 80 })
  term: string

  @Column({ type: 'varchar', length: 500 })
  meaning: string

  /** A sentence that uses the term. Null when the user has not written one. */
  @Column({ type: 'varchar', length: 500, nullable: true })
  example: string | null

  /** How the term is said, in IPA (for example "/ˈæp.əl/"). Null when not given. */
  @Column({ type: 'varchar', length: 80, nullable: true })
  ipa: string | null

  /** One of PARTS_OF_SPEECH (shared/src/word.ts). Null when not given. */
  @Column({ name: 'part_of_speech', type: 'varchar', length: 20, nullable: true })
  partOfSpeech: PartOfSpeech | null

  /**
   * The user's own notes on the word: a mnemonic, collocations, where they met it. Free text
   * that may run over several lines. Null when not given. Personal: never shown in the library.
   */
  @Column({ type: 'varchar', length: 1000, nullable: true })
  notes: string | null

  /**
   * The key words of the term: the one to three words, side by side, a learner most needs to
   * remember ("meet" in "meet hygiene standards"). Review gaps ask only for these and leave the
   * rest of the phrase in the sentence. Written as the term writes them (see shared/src/focus.ts).
   * Null until the learner or Penny gives them; a gap then asks for the whole term.
   */
  @Column({ type: 'varchar', length: 80, nullable: true })
  focus: string | null

  /** Lower-case, without the leading `#`. */
  @Column({ type: 'text', array: true, default: () => "'{}'" })
  tags: string[]

  /**
   * The id of the topic this word belongs to, or null when it has none.
   * PostgreSQL sets it back to null when that topic is deleted (ON DELETE SET NULL).
   */
  @Index()
  @ForeignKey(() => Topic, { onDelete: 'SET NULL' })
  @Column({ name: 'topic_id', type: 'uuid', nullable: true })
  topicId: string | null

  /**
   * The user whose word this is. Only they can see or change it (the library shows it to
   * everyone when its topic is shared). Deleting the user deletes their words (ON DELETE
   * CASCADE). Null only for words from before there were accounts, which nobody sees until
   * the first user claims them (see AuthService).
   */
  @Index()
  @ForeignKey(() => User, { onDelete: 'CASCADE' })
  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null

  /** When the row was inserted; set by PostgreSQL. Sent to the client as an ISO 8601 string. */
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date

  /** The JSON the API sends: every field but `userId`, which only the server needs. */
  toJSON(): Omit<Word, 'userId' | 'toJSON'> {
    const { userId: _userId, ...fields } = this
    return fields
  }
}
