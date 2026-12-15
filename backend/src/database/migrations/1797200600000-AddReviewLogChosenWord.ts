import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Keeps which word the learner picked when they answered wrongly: adds `chosen_word_id` to
 * the `review_logs` table. Matches `reviews/review-log.entity.ts`.
 *
 * Answers that already exist get null: nobody knows any more what was picked. Deleting the
 * picked word keeps the answer (it still counts as a miss) and only forgets the pick
 * (ON DELETE SET NULL). The FK_ name is the one TypeORM itself gives it, so a later
 * `migration:generate` sees no difference.
 */
export class AddReviewLogChosenWord1797200600000 implements MigrationInterface {
  name = 'AddReviewLogChosenWord1797200600000'

  /** Applies the change. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "review_logs" ADD "chosen_word_id" uuid`)
    await queryRunner.query(`
      ALTER TABLE "review_logs"
        ADD CONSTRAINT "FK_af2906b1bca75c8c27933c2ed34"
        FOREIGN KEY ("chosen_word_id") REFERENCES "words"("id")
        ON DELETE SET NULL ON UPDATE NO ACTION
    `)
  }

  /** Undoes the change (npm run migration:revert -w backend). */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "review_logs" DROP CONSTRAINT "FK_af2906b1bca75c8c27933c2ed34"`,
    )
    await queryRunner.query(`ALTER TABLE "review_logs" DROP COLUMN "chosen_word_id"`)
  }
}
