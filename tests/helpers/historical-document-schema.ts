import { sql, type MigrateUpArgs } from '@payloadcms/db-postgres'

// Historical migration tests restore these empty relations inside their rollback transaction.
export async function restoreLegacyDocumentSchema(db: MigrateUpArgs['db']): Promise<void> {
  await db.execute(sql`
    CREATE TABLE documents (
      id integer PRIMARY KEY,
      _status text,
      deleted_at timestamptz
    );
    CREATE TABLE _documents_v (id integer PRIMARY KEY, version_deleted_at timestamptz);
    CREATE TABLE documents_rels (user_groups_id integer);
    CREATE TABLE _documents_v_rels (user_groups_id integer);
    CREATE INDEX documents_deleted_at_idx ON documents (deleted_at);
    CREATE INDEX _documents_v_version_version_deleted_at_idx ON _documents_v (version_deleted_at);
    ALTER TABLE content_listing_items_rels ADD COLUMN documents_id integer;
    ALTER TABLE content_listing_items_rels ADD CONSTRAINT content_listing_items_rels_documents_fk
      FOREIGN KEY (documents_id) REFERENCES documents (id) ON DELETE CASCADE;
    CREATE INDEX content_listing_items_rels_documents_id_idx ON content_listing_items_rels (documents_id);
  `)
}
