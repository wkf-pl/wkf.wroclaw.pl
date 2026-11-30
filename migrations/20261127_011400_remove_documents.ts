import { sql, type MigrateUpArgs } from '@payloadcms/db-postgres'

import { ensureAttachmentListingAppearance } from './20261129_203309_attachment_listing_views'
import { withRelationalBlockAdapter } from './lib/block-layout-json'
import { migrateDocumentFiles, retireDocumentRegistry } from './lib/migrate-document-files'
import { retireDocumentContent } from './lib/retire-document-content'
import { rebuildTopicListingIndex } from './lib/topic-listing-data'

export async function up(arguments_: MigrateUpArgs): Promise<void> {
  const { db } = arguments_
  // Creating the privacy page and rebuilding the index use the current Payload schema.
  await ensureAttachmentListingAppearance(db)
  await db.execute(sql`
    LOCK TABLE url_aliases IN SHARE ROW EXCLUSIVE MODE;
    ALTER TABLE url_aliases_rels ADD COLUMN media_id integer;
    ALTER TABLE url_aliases_rels ADD CONSTRAINT url_aliases_rels_media_fk
      FOREIGN KEY (media_id) REFERENCES media(id) ON DELETE CASCADE;
    CREATE INDEX url_aliases_rels_media_id_idx ON url_aliases_rels (media_id);
  `)

  const targets = await withRelationalBlockAdapter(arguments_, () =>
    migrateDocumentFiles(arguments_),
  )
  await retireDocumentContent(db, targets)
  await retireDocumentRegistry(db, targets.retiredPageID)
  await db.execute(sql`
    DO $migration$
    DECLARE dependency record;
    BEGIN
      FOR dependency IN
        SELECT constraint_info.conrelid::regclass AS table_name, attribute.attname AS column_name
        FROM pg_constraint AS constraint_info
        JOIN pg_attribute AS attribute
          ON attribute.attrelid = constraint_info.conrelid AND attribute.attnum = constraint_info.conkey[1]
        WHERE constraint_info.contype = 'f' AND cardinality(constraint_info.conkey) = 1
          AND constraint_info.confrelid IN ('public.documents'::regclass, 'public.document_files'::regclass)
          AND constraint_info.conrelid NOT IN (
            'public.documents'::regclass, 'public.documents_rels'::regclass, 'public.document_files'::regclass,
            'public._documents_v'::regclass, 'public._documents_v_rels'::regclass
          )
      LOOP
        EXECUTE format('ALTER TABLE %s DROP COLUMN %I', dependency.table_name, dependency.column_name);
      END LOOP;
    END
    $migration$;

    ALTER TABLE url_aliases DROP COLUMN document_destination;
    DROP TABLE documents, documents_rels, document_files, _documents_v, _documents_v_rels;
    DROP TYPE enum_documents_document_type, enum_documents_status, enum__documents_v_version_document_type,
      enum__documents_v_version_status, enum_url_aliases_document_destination;

    DO $migration$
    DECLARE enum_type record;
    DECLARE field record;
    BEGIN
      FOR enum_type IN
        SELECT kind.oid, kind.typname,
          string_agg(quote_literal(value.enumlabel), ', ' ORDER BY value.enumsortorder)
            FILTER (WHERE value.enumlabel NOT IN ('document', 'documents', 'relatedDocuments')) AS retained_labels
        FROM pg_type AS kind
        JOIN pg_enum AS value ON value.enumtypid = kind.oid
        WHERE kind.typnamespace = 'public'::regnamespace
          AND (
            kind.typname IN ('target', 'enum_roles_permissions_resource', 'enum_content_listing_items_source')
            OR kind.typname ~ '^enum_.*_(target_type|blocks_current_item_field_field|blocks_listing_sources)$'
          )
        GROUP BY kind.oid, kind.typname
        HAVING bool_or(value.enumlabel IN ('document', 'documents', 'relatedDocuments'))
      LOOP
        -- These enums are generated per field. Renaming retains their original default expressions
        -- until the corresponding column has been cast to the replacement enum.
        EXECUTE format('ALTER TYPE public.%I RENAME TO retired_document_enum', enum_type.typname);
        EXECUTE format('CREATE TYPE public.%I AS ENUM (%s)', enum_type.typname, enum_type.retained_labels);
        FOR field IN
          SELECT format('%I.%I', namespace.nspname, relation.relname) AS table_name,
            attribute.attname AS column_name,
            pg_get_expr(attribute_default.adbin, attribute_default.adrelid) AS default_expression
          FROM pg_attribute AS attribute
          JOIN pg_class AS relation ON relation.oid = attribute.attrelid AND relation.relkind IN ('r', 'p')
          JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
          LEFT JOIN pg_attrdef AS attribute_default
            ON attribute_default.adrelid = attribute.attrelid AND attribute_default.adnum = attribute.attnum
          WHERE attribute.atttypid = enum_type.oid AND attribute.attnum > 0 AND NOT attribute.attisdropped
        LOOP
          EXECUTE format('ALTER TABLE %s ALTER COLUMN %I DROP DEFAULT', field.table_name, field.column_name);
          EXECUTE format(
            'ALTER TABLE %s ALTER COLUMN %I TYPE public.%I USING %I::text::public.%I',
            field.table_name, field.column_name, enum_type.typname, field.column_name, enum_type.typname
          );
          IF field.default_expression IS NOT NULL THEN
            EXECUTE format(
              'ALTER TABLE %s ALTER COLUMN %I SET DEFAULT %s',
              field.table_name, field.column_name,
              replace(field.default_expression, 'retired_document_enum', quote_ident(enum_type.typname))
            );
          END IF;
        END LOOP;
        DROP TYPE retired_document_enum;
      END LOOP;
    END
    $migration$;
  `)

  await withRelationalBlockAdapter(arguments_, () => rebuildTopicListingIndex(arguments_))
}

export async function down(): Promise<void> {
  throw new Error(
    'Restore the pre-migration PostgreSQL backup and the associated Blob Storage checkpoint to recover retired documents.',
  )
}
