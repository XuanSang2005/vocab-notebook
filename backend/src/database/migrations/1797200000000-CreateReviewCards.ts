import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Creates the spaced-repetition tables: `review_cards` (one FSRS card per word that has been
 * reviewed) and `review_logs` (every quiz answer). Matches `reviews/review-card.entity.ts` and
 * `reviews/review-log.entity.ts`.
 *
 * Both hang off a word and go when the word is deleted (ON DELETE CASCADE).
 * The names starting with PK_, IDX_ and FK_ are the ones TypeORM itself gives them, so a later
 * `migration:generate` sees no difference between these tables and the entities.
 */
export class CreateReviewCards1797200000000 implements MigrationInterface {
  name = 'CreateReviewCards1797200000000'

  /** Applies the change. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "review_cards" (
        "word_id" uuid NOT NULL,
        "due" TIMESTAMP WITH TIME ZONE NOT NULL,
        "stability" double precision NOT NULL,
        "difficulty" double precision NOT NULL,
        "scheduled_days" double precision NOT NULL,
        "learning_step" smallint NOT NULL,
        "reps" integer NOT NULL,
        "lapses" integer NOT NULL,
        "state" smallint NOT NULL,
        "last_review" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_1d571d532b0cda949b5ca6090ab" PRIMARY KEY ("word_id")
      )
    `)
    // The due list asks for the cards with due <= now.
    await queryRunner.query(`
      CREATE INDEX "IDX_afe77f5e19f29539cfe4c40dee" ON "review_cards" ("due")
    `)
    await queryRunner.query(`
      ALTER TABLE "review_cards"
        ADD CONSTRAINT "FK_1d571d532b0cda949b5ca6090ab"
        FOREIGN KEY ("word_id") REFERENCES "words"("id")
        ON DELETE CASCADE ON UPDATE NO ACTION
    `)

    await queryRunner.query(`
      CREATE TABLE "review_logs" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "word_id" uuid NOT NULL,
        "rating" smallint NOT NULL,
        "kind" character varying(30) NOT NULL,
        "correct" boolean NOT NULL,
        "ms" integer,
        "state_before" smallint NOT NULL,
        "due_before" TIMESTAMP WITH TIME ZONE,
        "stability_after" double precision NOT NULL,
        "difficulty_after" double precision NOT NULL,
        "reviewed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_50f4c1ba68709ee9db5e55caace" PRIMARY KEY ("id")
      )
    `)
    // A word's answers in order, and "answers since this morning".
    await queryRunner.query(`
      CREATE INDEX "IDX_820dd62fcc2e5a60d43e3585c2" ON "review_logs" ("word_id", "reviewed_at")
    `)
    await queryRunner.query(`
      ALTER TABLE "review_logs"
        ADD CONSTRAINT "FK_fe2fc21a01a67a21beee7660745"
        FOREIGN KEY ("word_id") REFERENCES "words"("id")
        ON DELETE CASCADE ON UPDATE NO ACTION
    `)
  }

  /** Undoes the change (npm run migration:revert -w backend). */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "review_logs" DROP CONSTRAINT "FK_fe2fc21a01a67a21beee7660745"
    `)
    await queryRunner.query(`DROP INDEX "IDX_820dd62fcc2e5a60d43e3585c2"`)
    await queryRunner.query(`DROP TABLE "review_logs"`)
    await queryRunner.query(`
      ALTER TABLE "review_cards" DROP CONSTRAINT "FK_1d571d532b0cda949b5ca6090ab"
    `)
    await queryRunner.query(`DROP INDEX "IDX_afe77f5e19f29539cfe4c40dee"`)
    await queryRunner.query(`DROP TABLE "review_cards"`)
  }
}
