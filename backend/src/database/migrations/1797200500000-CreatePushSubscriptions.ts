import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * Creates `push_subscriptions`: the browsers that asked for review reminders, with what is
 * needed to send them a push message, and when the person was last reminded. Matches
 * `reminders/push-subscription.entity.ts`.
 *
 * A subscription belongs to a user and goes when the user is deleted (ON DELETE CASCADE).
 * The names starting with PK_, IDX_ and FK_ are the ones TypeORM itself gives them, so a later
 * `migration:generate` sees no difference between this table and the entity.
 */
export class CreatePushSubscriptions1797200500000 implements MigrationInterface {
  name = 'CreatePushSubscriptions1797200500000'

  /** Applies the change. */
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "push_subscriptions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "endpoint" text NOT NULL,
        "p256dh" character varying(200) NOT NULL,
        "auth" character varying(100) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "last_reminded_at" TIMESTAMP WITH TIME ZONE,
        "last_reminded_due" integer,
        CONSTRAINT "PK_757fc8f00c34f66832668dc2e53" PRIMARY KEY ("id")
      )
    `)
    // A person's subscriptions, when they turn reminders off or the scheduler reminds them.
    await queryRunner.query(
      `CREATE INDEX "IDX_6771f119f1c06d2ccf38f23866" ON "push_subscriptions" ("user_id")`,
    )
    // One row per browser: subscribing again from the same browser updates it.
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_0008bdfd174e533a3f98bf9af1" ON "push_subscriptions" ("endpoint")`,
    )
    await queryRunner.query(`
      ALTER TABLE "push_subscriptions"
        ADD CONSTRAINT "FK_6771f119f1c06d2ccf38f238664"
        FOREIGN KEY ("user_id") REFERENCES "users"("id")
        ON DELETE CASCADE ON UPDATE NO ACTION
    `)
  }

  /** Undoes the change (npm run migration:revert -w backend). Every subscription is lost. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "push_subscriptions"`)
  }
}
