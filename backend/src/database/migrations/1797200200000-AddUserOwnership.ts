import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Gives every notebook an owner, and lets people make an account with an email and a password.
 * Matches `words/word.entity.ts`, `topics/topic.entity.ts` and `auth/user.entity.ts`.
 *
 * - `words.user_id` and `topics.user_id`: whose word or topic it is. Deleting a user deletes
 *   their words and topics (ON DELETE CASCADE). Nullable, because the rows that exist already
 *   belong to nobody yet: the first user who signs in claims them (see auth.service.ts), and
 *   until then nobody sees them.
 * - A topic name is unique per user now: `UQ_topics_lower_name` on lower(name) becomes
 *   `UQ_topics_user_lower_name` on (user_id, lower(name)).
 * - `users.password_hash` for email accounts, and `users.provider_id` grows to 254 characters,
 *   because for an email account it holds the email.
 *
 * The names starting with IDX_ and FK_ are the ones TypeORM itself gives them, so a later
 * `migration:generate` sees no difference between these tables and the entities.
 * `UQ_topics_user_lower_name` is our own name: TypeORM cannot describe an index on an
 * expression, and topic.entity.ts tells it to leave this one alone.
 */
export class AddUserOwnership1797200200000 implements MigrationInterface {
  name = 'AddUserOwnership1797200200000'

  /** Applies the change. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "provider_id" TYPE character varying(254)`,
    )
    await queryRunner.query(`ALTER TABLE "users" ADD "password_hash" text`)

    // The words and topics that already exist start with no owner (null).
    await queryRunner.query(`ALTER TABLE "words" ADD "user_id" uuid`)
    await queryRunner.query(`CREATE INDEX "IDX_150aad5dbb7e13ebdeedbd8ea9" ON "words" ("user_id")`)
    await queryRunner.query(`
      ALTER TABLE "words"
        ADD CONSTRAINT "FK_150aad5dbb7e13ebdeedbd8ea99"
        FOREIGN KEY ("user_id") REFERENCES "users"("id")
        ON DELETE CASCADE ON UPDATE NO ACTION
    `)

    await queryRunner.query(`ALTER TABLE "topics" ADD "user_id" uuid`)
    await queryRunner.query(`CREATE INDEX "IDX_d6c99a7b01054f517888219294" ON "topics" ("user_id")`)
    await queryRunner.query(`
      ALTER TABLE "topics"
        ADD CONSTRAINT "FK_d6c99a7b01054f5178882192940"
        FOREIGN KEY ("user_id") REFERENCES "users"("id")
        ON DELETE CASCADE ON UPDATE NO ACTION
    `)

    // One user cannot have two topics with the same name, ignoring case; two users can.
    await queryRunner.query(`DROP INDEX "UQ_topics_lower_name"`)
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_topics_user_lower_name" ON "topics" ("user_id", lower("name"))
    `)
  }

  /**
   * Undoes the change (npm run migration:revert -w backend). Words and topics are kept, but
   * no longer say whose they are. Email accounts are deleted: without the password column
   * nobody could sign in to them, and their emails may not fit `provider_id` once it is
   * varchar(64) again.
   *
   * Fails, like any unique index would, if two users had topics with the same name: rename
   * one of them first.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "UQ_topics_user_lower_name"`)
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_topics_lower_name" ON "topics" (lower("name"))
    `)

    await queryRunner.query(`ALTER TABLE "topics" DROP CONSTRAINT "FK_d6c99a7b01054f5178882192940"`)
    await queryRunner.query(`DROP INDEX "IDX_d6c99a7b01054f517888219294"`)
    await queryRunner.query(`ALTER TABLE "topics" DROP COLUMN "user_id"`)

    await queryRunner.query(`ALTER TABLE "words" DROP CONSTRAINT "FK_150aad5dbb7e13ebdeedbd8ea99"`)
    await queryRunner.query(`DROP INDEX "IDX_150aad5dbb7e13ebdeedbd8ea9"`)
    await queryRunner.query(`ALTER TABLE "words" DROP COLUMN "user_id"`)

    await queryRunner.query(`DELETE FROM "users" WHERE "provider" = 'email'`)
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "password_hash"`)
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "provider_id" TYPE character varying(64)`,
    )
  }
}
