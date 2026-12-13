import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Creates the `topics` table and gives each word an optional topic (`words.topic_id`).
 * Matches `topics/topic.entity.ts` and `words/word.entity.ts`.
 *
 * The names starting with PK_, IDX_ and FK_ are the ones TypeORM itself gives them, so a later
 * `migration:generate` sees no difference between these tables and the entities.
 * `UQ_topics_lower_name` is our own name: TypeORM cannot describe an index on an expression,
 * and topic.entity.ts tells it to leave this one alone.
 */
export class CreateTopics1797096382041 implements MigrationInterface {
  name = 'CreateTopics1797096382041'

  /** Applies the change. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "topics" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "name" character varying(40) NOT NULL,
        "color" character varying(10) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_e4aa99a3fa60ec3a37d1fc4e853" PRIMARY KEY ("id")
      )
    `)
    // Two topics cannot have the same name, ignoring case: "Travel" and "travel" clash.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_topics_lower_name" ON "topics" (lower("name"))
    `)

    // Words that already exist start with no topic (null).
    await queryRunner.query(`ALTER TABLE "words" ADD "topic_id" uuid`)
    await queryRunner.query(`
      CREATE INDEX "IDX_96e2faa5af4d123a0e08550dc3" ON "words" ("topic_id")
    `)
    // Deleting a topic keeps its words: their topic_id becomes null.
    await queryRunner.query(`
      ALTER TABLE "words"
        ADD CONSTRAINT "FK_96e2faa5af4d123a0e08550dc34"
        FOREIGN KEY ("topic_id") REFERENCES "topics"("id")
        ON DELETE SET NULL ON UPDATE NO ACTION
    `)
  }

  /** Undoes the change (npm run migration:revert -w backend). */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "words" DROP CONSTRAINT "FK_96e2faa5af4d123a0e08550dc34"
    `)
    await queryRunner.query(`DROP INDEX "IDX_96e2faa5af4d123a0e08550dc3"`)
    await queryRunner.query(`ALTER TABLE "words" DROP COLUMN "topic_id"`)
    await queryRunner.query(`DROP INDEX "UQ_topics_lower_name"`)
    await queryRunner.query(`DROP TABLE "topics"`)
  }
}
