import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm'

/**
 * One vocabulary entry the user has noted. A row of the `words` table.
 *
 * The API returns this object as it is, so the property names here are the JSON field names:
 * `{ id, term, meaning, example, tags, createdAt }`.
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

  /** Lower-case, without the leading `#`. */
  @Column({ type: 'text', array: true, default: () => "'{}'" })
  tags: string[]

  /** When the row was inserted; set by PostgreSQL. Sent to the client as an ISO 8601 string. */
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date
}
