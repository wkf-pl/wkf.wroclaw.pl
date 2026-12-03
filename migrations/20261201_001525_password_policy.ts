import { type MigrateUpArgs, type MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "password_policy_audit" (
    "id" serial PRIMARY KEY NOT NULL,
    "actor_id" varchar NOT NULL,
    "account_ids" jsonb NOT NULL,
    "required_at" timestamp(3) with time zone NOT NULL,
    "reason" varchar NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  ALTER TABLE "users" ADD COLUMN "invitation_pending" boolean;
  ALTER TABLE "users" ADD COLUMN "password_policy_version" numeric;
  ALTER TABLE "users" ADD COLUMN "password_change_required_at" timestamp(3) with time zone;
  ALTER TABLE "users" ADD COLUMN "password_breach_check_due_at" timestamp(3) with time zone;
  CREATE INDEX "password_policy_audit_updated_at_idx" ON "password_policy_audit" USING btree ("updated_at");
  CREATE INDEX "password_policy_audit_created_at_idx" ON "password_policy_audit" USING btree ("created_at");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "password_policy_audit" CASCADE;
  ALTER TABLE "users" DROP COLUMN "invitation_pending";
  ALTER TABLE "users" DROP COLUMN "password_policy_version";
  ALTER TABLE "users" DROP COLUMN "password_change_required_at";
  ALTER TABLE "users" DROP COLUMN "password_breach_check_due_at";`)
}
