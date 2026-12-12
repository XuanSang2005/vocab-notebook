import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Creates the `words` table: one row per vocabulary word. Matches `words/word.entity.ts`.
 *
 * `gen_random_uuid()` is built into PostgreSQL 13 and newer.
 * The primary key's name is the one TypeORM itself gives it, so a later
 * `migration:generate` sees no difference between this table and the entity.
 */
export class CreateWords1797079804273 implements MigrationInterface {
  name = 'CreateWords1797079804273'

  /** Applies the change. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "words" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "term" character varying(80) NOT NULL,
        "meaning" character varying(500) NOT NULL,
        "example" character varying(500),
        "tags" text array NOT NULL DEFAULT '{}',
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_feaf97accb69a7f355fa6f58a3d" PRIMARY KEY ("id")
      )
    `)
  }

  /** Undoes the change (npm run migration:revert -w backend). */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "words"`)
  }
}
