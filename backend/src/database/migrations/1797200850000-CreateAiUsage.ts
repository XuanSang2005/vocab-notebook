import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Creates `ai_usage`: the tokens of every AI call, one row per call, by user, feature and day.
 * It shows what each of Penny's features costs, and holds each user to their daily number of
 * AI calls. Matches `agent/ai-usage.entity.ts`.
 *
 * A user's rows go with the user (ON DELETE CASCADE). The index serves the daily-limit check,
 * which counts a user's rows of one day before every call. The names starting with PK_, IDX_
 * and FK_ are the ones TypeORM itself gives them, so a later `migration:generate` sees no
 * difference between this table and the entity.
 */
export class CreateAiUsage1797200850000 implements MigrationInterface {
  name = 'CreateAiUsage1797200850000'

  /** Applies the change. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "ai_usage" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "feature" character varying(32) NOT NULL,
        "model" character varying(64) NOT NULL,
        "day" date NOT NULL,
        "input_tokens" integer NOT NULL,
        "output_tokens" integer NOT NULL,
        "cache_read_tokens" integer NOT NULL,
        "cache_write_tokens" integer NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_3dddab3a15520a9c3eba859195d" PRIMARY KEY ("id")
      )
    `)
    await queryRunner.query(
      `CREATE INDEX "IDX_502af6de6621a7b14327781c2e" ON "ai_usage" ("user_id", "day")`,
    )
    await queryRunner.query(`
      ALTER TABLE "ai_usage"
        ADD CONSTRAINT "FK_1b342fd5b20e5ffca652770404d"
        FOREIGN KEY ("user_id") REFERENCES "users"("id")
        ON DELETE CASCADE ON UPDATE NO ACTION
    `)
  }

  /** Undoes the change (npm run migration:revert -w backend). */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "ai_usage"`)
  }
}
