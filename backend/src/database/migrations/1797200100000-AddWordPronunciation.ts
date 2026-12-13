import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Lets a word say how it is pronounced and what kind of word it is: adds `ipa` and
 * `part_of_speech` to the `words` table. Matches `words/word.entity.ts`.
 *
 * Words that already exist keep both empty (null). Which parts of speech are allowed is
 * checked by the API (PARTS_OF_SPEECH in `words/word.rules.ts`), not by the table.
 */
export class AddWordPronunciation1797200100000 implements MigrationInterface {
  name = 'AddWordPronunciation1797200100000'

  /** Applies the change. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "words" ADD "ipa" character varying(80)`)
    await queryRunner.query(`ALTER TABLE "words" ADD "part_of_speech" character varying(20)`)
  }

  /** Undoes the change (npm run migration:revert -w backend). */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "words" DROP COLUMN "part_of_speech"`)
    await queryRunner.query(`ALTER TABLE "words" DROP COLUMN "ipa"`)
  }
}
