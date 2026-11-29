import { type MigrateUpArgs, type MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function ensureAttachmentListingAppearance(db: MigrateUpArgs['db']): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "page_templates_blocks_attachments" ADD COLUMN IF NOT EXISTS "appearance" jsonb;
  ALTER TABLE "_page_templates_v_blocks_attachments" ADD COLUMN IF NOT EXISTS "appearance" jsonb;
  ALTER TABLE "pages_blocks_attachments" ADD COLUMN IF NOT EXISTS "appearance" jsonb;
  ALTER TABLE "_pages_v_blocks_attachments" ADD COLUMN IF NOT EXISTS "appearance" jsonb;
  ALTER TABLE "posts_blocks_attachments" ADD COLUMN IF NOT EXISTS "appearance" jsonb;
  ALTER TABLE "_posts_v_blocks_attachments" ADD COLUMN IF NOT EXISTS "appearance" jsonb;
  ALTER TABLE "events_blocks_attachments" ADD COLUMN IF NOT EXISTS "appearance" jsonb;
  ALTER TABLE "_events_v_blocks_attachments" ADD COLUMN IF NOT EXISTS "appearance" jsonb;
  ALTER TABLE "event_cycles_blocks_attachments" ADD COLUMN IF NOT EXISTS "appearance" jsonb;
  ALTER TABLE "_event_cycles_v_blocks_attachments" ADD COLUMN IF NOT EXISTS "appearance" jsonb;
  ALTER TABLE "partners_blocks_attachments" ADD COLUMN IF NOT EXISTS "appearance" jsonb;
  ALTER TABLE "_partners_v_blocks_attachments" ADD COLUMN IF NOT EXISTS "appearance" jsonb;
  ALTER TABLE "homepage_sections_blocks_attachments" ADD COLUMN IF NOT EXISTS "appearance" jsonb;
  ALTER TABLE "_homepage_sections_v_blocks_attachments" ADD COLUMN IF NOT EXISTS "appearance" jsonb;`)
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await ensureAttachmentListingAppearance(db)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "page_templates_blocks_attachments" DROP COLUMN "appearance";
  ALTER TABLE "_page_templates_v_blocks_attachments" DROP COLUMN "appearance";
  ALTER TABLE "pages_blocks_attachments" DROP COLUMN "appearance";
  ALTER TABLE "_pages_v_blocks_attachments" DROP COLUMN "appearance";
  ALTER TABLE "posts_blocks_attachments" DROP COLUMN "appearance";
  ALTER TABLE "_posts_v_blocks_attachments" DROP COLUMN "appearance";
  ALTER TABLE "events_blocks_attachments" DROP COLUMN "appearance";
  ALTER TABLE "_events_v_blocks_attachments" DROP COLUMN "appearance";
  ALTER TABLE "event_cycles_blocks_attachments" DROP COLUMN "appearance";
  ALTER TABLE "_event_cycles_v_blocks_attachments" DROP COLUMN "appearance";
  ALTER TABLE "partners_blocks_attachments" DROP COLUMN "appearance";
  ALTER TABLE "_partners_v_blocks_attachments" DROP COLUMN "appearance";
  ALTER TABLE "homepage_sections_blocks_attachments" DROP COLUMN "appearance";
  ALTER TABLE "_homepage_sections_v_blocks_attachments" DROP COLUMN "appearance";`)
}
