import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Creates `word_comparisons`: Penny's comparison card for two words the learner mixes up,
 * kept once per user and pair. Matches `agent/word-comparison.entity.ts`.
 *
 * A card goes when its user or either of its words is deleted (ON DELETE CASCADE). The names
 * starting with PK_, UQ_ and FK_ are the ones TypeORM itself gives them, so a later
 * `migration:generate` sees no difference between this table and the entity.
 */
export class CreateWordComparisons1797200600001 implements MigrationInterface {
  name = 'CreateWordComparisons1797200600001'

  /** Applies the change. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "word_comparisons" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "first_word_id" uuid NOT NULL,
        "second_word_id" uuid NOT NULL,
        "source" character varying(64) NOT NULL,
        "explanation" character varying(1000) NOT NULL,
        "first_example" character varying(500) NOT NULL,
        "first_answer" character varying(120) NOT NULL,
        "second_example" character varying(500) NOT NULL,
        "second_answer" character varying(120) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_df03b3cf5589eec98f95057cc53" UNIQUE ("user_id", "first_word_id", "second_word_id"),
        CONSTRAINT "PK_22d6cd63eb5ffb52cfda031e4aa" PRIMARY KEY ("id")
      )
    `)
    await queryRunner.query(`
      ALTER TABLE "word_comparisons"
        ADD CONSTRAINT "FK_222cb88b6476a4349ebc738b592"
        FOREIGN KEY ("user_id") REFERENCES "users"("id")
        ON DELETE CASCADE ON UPDATE NO ACTION
    `)
    await queryRunner.query(`
      ALTER TABLE "word_comparisons"
        ADD CONSTRAINT "FK_23b743245a866aa3d56796765a5"
        FOREIGN KEY ("first_word_id") REFERENCES "words"("id")
        ON DELETE CASCADE ON UPDATE NO ACTION
    `)
    await queryRunner.query(`
      ALTER TABLE "word_comparisons"
        ADD CONSTRAINT "FK_adf2455cd8bba517f5de9bc975b"
        FOREIGN KEY ("second_word_id") REFERENCES "words"("id")
        ON DELETE CASCADE ON UPDATE NO ACTION
    `)
  }

  /** Undoes the change (npm run migration:revert -w backend). */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "word_comparisons"`)
  }
}
