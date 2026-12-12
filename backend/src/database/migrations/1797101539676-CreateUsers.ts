import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Creates the `users` table: one row per person who has signed in with Google or Facebook.
 * Matches `auth/user.entity.ts`.
 *
 * The names starting with PK_ and UQ_ are the ones TypeORM itself gives them, so a later
 * `migration:generate` sees no difference between this table and the entity.
 */
export class CreateUsers1797101539676 implements MigrationInterface {
  name = 'CreateUsers1797101539676'

  /** Applies the change. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    // A person is one row per provider: the pair (provider, provider_id) cannot repeat.
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "provider" character varying(10) NOT NULL,
        "provider_id" character varying(64) NOT NULL,
        "name" character varying(120) NOT NULL,
        "email" character varying(254),
        "avatar_url" text,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_9c126dfdc9977c5a43780494471" UNIQUE ("provider", "provider_id"),
        CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id")
      )
    `)
  }

  /** Undoes the change (npm run migration:revert -w backend). */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "users"`)
  }
}
