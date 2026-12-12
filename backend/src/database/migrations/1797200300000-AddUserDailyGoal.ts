import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Lets each person choose how many words they want to review a day: adds `daily_goal` to the
 * `users` table. Matches `auth/user.entity.ts`.
 *
 * Everyone who already has an account starts with the default goal, 10 words a day. Which
 * goals are allowed (1 to 200) is checked by the API (PROGRESS_LIMITS in
 * `progress/progress.rules.ts`), not by the table.
 */
export class AddUserDailyGoal1797200300000 implements MigrationInterface {
  name = 'AddUserDailyGoal1797200300000'

  /** Applies the change. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD "daily_goal" smallint NOT NULL DEFAULT '10'`)
  }

  /** Undoes the change (npm run migration:revert -w backend). Every goal is lost. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "daily_goal"`)
  }
}
