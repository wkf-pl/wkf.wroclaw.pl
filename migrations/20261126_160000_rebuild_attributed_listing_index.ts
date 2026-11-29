import type { MigrateUpArgs } from '@payloadcms/db-postgres'

import { ensureAttachmentListingAppearance } from './20261129_203309_attachment_listing_views'
import { rebuildTopicListingIndex } from './lib/topic-listing-data'

export async function up({ db, req }: MigrateUpArgs): Promise<void> {
  // The projection can populate pages using the current block schema.
  await ensureAttachmentListingAppearance(db)
  await rebuildTopicListingIndex({ db, req })
}

export async function down(): Promise<void> {
  // The index is derived from the current documents, with no schema changes to reverse.
}
