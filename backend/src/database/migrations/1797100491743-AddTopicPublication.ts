import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Lets a topic be shared in the library: adds `description`, `shared_by` and `published_at`
 * to the `topics` table. Matches `topics/topic.entity.ts`.
 *
 * Topics that already exist stay private (`published_at` is null).
 */
export class AddTopicPublication1797100491743 implements MigrationInterface {
  name = 'AddTopicPublication1797100491743'

  /** Applies the change. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "topics" ADD "description" character varying(200)`)
    await queryRunner.query(`ALTER TABLE "topics" ADD "shared_by" character varying(40)`)
    await queryRunner.query(`ALTER TABLE "topics" ADD "published_at" TIMESTAMP WITH TIME ZONE`)
  }

  /** Undoes the change (npm run migration:revert -w backend). */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "topics" DROP COLUMN "published_at"`)
    await queryRunner.query(`ALTER TABLE "topics" DROP COLUMN "shared_by"`)
    await queryRunner.query(`ALTER TABLE "topics" DROP COLUMN "description"`)
  }
}
