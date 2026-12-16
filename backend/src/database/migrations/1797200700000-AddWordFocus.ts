import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Lets a word carry its key words (`focus`): the one to three words of a phrase a learner most
 * needs to remember ("meet" in "meet hygiene standards"), the only part review gaps ask for.
 * Matches `words/word.entity.ts`.
 *
 * Words that already exist get none (null): their gaps ask for the whole term, as before,
 * until the learner or Penny gives key words.
 */
export class AddWordFocus1797200700000 implements MigrationInterface {
  name = 'AddWordFocus1797200700000'

  /** Applies the change. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "words" ADD "focus" character varying(80)`)
  }

  /** Undoes the change (npm run migration:revert -w backend). */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "words" DROP COLUMN "focus"`)
  }
}
