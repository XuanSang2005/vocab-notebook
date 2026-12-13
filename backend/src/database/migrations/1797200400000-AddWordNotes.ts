import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Lets a word carry the user's own notes (a mnemonic, collocations, where they met it): adds
 * `notes` to the `words` table. Matches `words/word.entity.ts`.
 *
 * Words that already exist get no notes (null). The notes are personal: the library never
 * shows them.
 */
export class AddWordNotes1797200400000 implements MigrationInterface {
  name = 'AddWordNotes1797200400000'

  /** Applies the change. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "words" ADD "notes" character varying(1000)`)
  }

  /** Undoes the change (npm run migration:revert -w backend). */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "words" DROP COLUMN "notes"`)
  }
}
