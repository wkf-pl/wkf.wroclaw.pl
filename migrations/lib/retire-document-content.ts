import { sql, type MigrateUpArgs } from '@payloadcms/db-postgres'

type MigrationDatabase = MigrateUpArgs['db']

const listingOwners = [
  'page_templates',
  'pages',
  'posts',
  'events',
  'event_cycles',
  'partners',
  'homepage_sections',
]

export async function retireDocumentContent(
  db: MigrationDatabase,
  targets: {
    statuteID: number | null
    privacyDocumentID: number | null
    privacyPageID: number | null
    retiredPageID: number | null
  },
): Promise<void> {
  await db.execute(sql`
    CREATE TEMP TABLE retired_document_targets (collection text, target_id integer, address text) ON COMMIT DROP
  `)
  await db.execute(sql`
    INSERT INTO retired_document_targets (collection, target_id, address) VALUES
      ('documents', ${targets.statuteID}, '/statut'),
      ('documents', ${targets.privacyDocumentID}, ${targets.privacyPageID ? '/polityka-prywatnosci' : '#top'}),
      ('pages', ${targets.retiredPageID}, '');
  `)

  await migrateLinks(db, Boolean(targets.privacyPageID))
  await db.execute(createPathShiftFunction)
  for (const owner of listingOwners) {
    await retireDocumentListings(db, owner, targets.retiredPageID)
    await retireDocumentListings(db, `_${owner}_v`, targets.retiredPageID)
  }

  await db.execute(sql`
    DELETE FROM roles_permissions WHERE resource = 'documents';
    DELETE FROM content_listing_items WHERE source = 'documents';

    DO $migration$
    DECLARE relation record;
    BEGIN
      FOR relation IN
        SELECT table_name FROM information_schema.columns
        WHERE table_schema = 'public' AND column_name IN ('documents_id', 'document_files_id')
          AND table_name NOT IN ('documents_rels', '_documents_v_rels')
        GROUP BY table_name HAVING bool_or(column_name = 'documents_id')
      LOOP
        EXECUTE format('DELETE FROM public.%I WHERE documents_id IS NOT NULL', relation.table_name);
      END LOOP;
      DELETE FROM payload_locked_documents_rels WHERE document_files_id IS NOT NULL;
    END
    $migration$;
  `)
}

async function migrateLinks(db: MigrationDatabase, hasPrivacyPage: boolean): Promise<void> {
  await db.execute(sql`
    CREATE FUNCTION pg_temp.retired_document_address(address text, has_privacy_page boolean)
    RETURNS text LANGUAGE sql IMMUTABLE AS $function$
      SELECT CASE
        WHEN path ~ '^/dokumenty/statut-wroclawskiego-klubu-fantastyki($|/plik/7$)'
          THEN '/statut' || suffix
        WHEN path = '/dokumenty/polityka-prywatnosci'
          THEN CASE WHEN has_privacy_page THEN '/polityka-prywatnosci' || suffix ELSE '#top' END
        WHEN path ~ '^/dokumenty(/|$)' THEN ''
        ELSE NULL
      END
      FROM (
        SELECT regexp_replace(
                 regexp_replace(split_part(split_part(address, '?', 1), '#', 1),
                   '^https?://(www[.])?wkf[.]wroclaw[.]pl/', '/'),
                 '^dokumenty', '/dokumenty') AS path,
               substring(address from '[?#].*$') AS search
      ) AS parts
      CROSS JOIN LATERAL (SELECT COALESCE(search, '') AS suffix) AS parameters
      WHERE address !~ '^//';
    $function$;

    CREATE FUNCTION pg_temp.retire_document_rich_links(node jsonb, has_privacy_page boolean)
    RETURNS jsonb LANGUAGE plpgsql STABLE AS $function$
    DECLARE fields jsonb;
    DECLARE destination text;
    DECLARE converted_children jsonb;
    BEGIN
      CASE jsonb_typeof(node)
        WHEN 'array' THEN
          RETURN (
            SELECT COALESCE(jsonb_agg(child ORDER BY position, child_position), '[]'::jsonb)
            FROM jsonb_array_elements(node) WITH ORDINALITY AS original(value, position)
            CROSS JOIN LATERAL (
              SELECT pg_temp.retire_document_rich_links(value, has_privacy_page) AS rewritten
            ) AS conversion
            CROSS JOIN LATERAL jsonb_array_elements(
              CASE WHEN jsonb_typeof(rewritten) = 'array' THEN rewritten ELSE jsonb_build_array(rewritten) END
            ) WITH ORDINALITY AS children(child, child_position)
          );
        WHEN 'object' THEN
          IF node ? 'root' THEN
            RETURN jsonb_set(node, '{root}', pg_temp.retire_document_rich_links(node->'root', has_privacy_page));
          END IF;
          IF jsonb_typeof(node->'children') = 'array' THEN
            converted_children := pg_temp.retire_document_rich_links(node->'children', has_privacy_page);
            node := jsonb_set(node, '{children}', converted_children);
          END IF;
          IF node->>'type' NOT IN ('link', 'autolink') OR NOT node ? 'fields' THEN RETURN node; END IF;
          fields := node->'fields';

          IF fields->>'targetType' = 'document' OR fields#>>'{doc,relationTo}' = 'documents' THEN
            SELECT address INTO destination FROM retired_document_targets WHERE collection = 'documents' AND target_id::text IN (
              fields->>'document', fields#>>'{document,id}', fields#>>'{doc,value}', fields#>>'{doc,value,id}'
            );
            destination := COALESCE(destination, '');
          ELSIF fields->>'targetType' = 'page' OR fields#>>'{doc,relationTo}' = 'pages' THEN
            SELECT address INTO destination FROM retired_document_targets WHERE collection = 'pages' AND target_id::text IN (
              fields->>'page', fields#>>'{page,id}', fields#>>'{doc,value}', fields#>>'{doc,value,id}'
            );
          ELSE
            destination := pg_temp.retired_document_address(
              COALESCE(NULLIF(fields->>'url', ''), CASE fields->>'customScheme'
                WHEN 'path' THEN '/' || (fields->>'customAddress')
                WHEN 'https' THEN 'https://' || (fields->>'customAddress')
                WHEN 'http' THEN 'http://' || (fields->>'customAddress')
              END), has_privacy_page
            );
          END IF;

          IF destination IS NULL THEN RETURN node; END IF;
          IF destination = '' THEN RETURN COALESCE(converted_children, '[]'::jsonb); END IF;
          RETURN jsonb_set(node, '{fields}', (fields - 'doc' - 'document') || jsonb_build_object(
            'targetType', 'custom', 'linkType', 'custom',
            'customScheme', CASE WHEN left(destination, 1) = '#' THEN 'anchor' ELSE 'path' END,
            'customAddress', substring(destination from 2), 'url', destination
          ));
        ELSE
          RETURN node;
      END CASE;
    END
    $function$;
  `)
  await db.execute(sql`
    SELECT set_config('wkf.migration_privacy_page', ${String(hasPrivacyPage)}, true)
  `)
  await db.execute(sql`
    DO $migration$
    DECLARE field record;
    DECLARE has_privacy_page boolean := current_setting('wkf.migration_privacy_page')::boolean;
    BEGIN
      FOR field IN
        SELECT table_name,
          EXISTS (SELECT 1 FROM information_schema.columns AS col
                  WHERE col.table_schema = 'public' AND col.table_name = link.table_name
                    AND col.column_name = 'action_source') AS has_action_source
        FROM information_schema.columns AS link
        WHERE table_schema = 'public' AND column_name = 'document_id' AND table_name <> 'document_files'
      LOOP
        IF field.has_action_source THEN
          EXECUTE format(
            'UPDATE public.%I SET target_type = ''custom''
             WHERE action_source = ''contextAction'' AND target_type = ''document''', field.table_name
          );
        END IF;

        EXECUTE format(
          'WITH destinations AS (
            SELECT link.id,
              CASE WHEN target_type = ''document'' THEN COALESCE(legacy.address, '''')
                WHEN target_type = ''page'' THEN retired_page.address
                WHEN target_type = ''custom'' THEN pg_temp.retired_document_address(
                  CASE custom_scheme WHEN ''path'' THEN ''/'' WHEN ''https'' THEN ''https://''
                    WHEN ''http'' THEN ''http://'' END || custom_address, $1
                )
              END AS address
            FROM public.%1$I AS link
            LEFT JOIN retired_document_targets AS legacy ON legacy.collection = ''documents'' AND legacy.target_id = link.document_id
            LEFT JOIN retired_document_targets AS retired_page ON retired_page.collection = ''pages'' AND retired_page.target_id = link.page_id
            %2$s
          ), removed AS (
            DELETE FROM public.%1$I AS link USING destinations
            WHERE link.id = destinations.id AND destinations.address = ''''
          )
          UPDATE public.%1$I AS link
          SET target_type = ''custom'', custom_scheme = CASE WHEN left(destinations.address, 1) = ''#''
              THEN ''anchor'' ELSE ''path'' END::%3$s,
              custom_address = substring(destinations.address FROM 2)
          FROM destinations WHERE link.id = destinations.id AND destinations.address <> ''''',
          field.table_name,
          CASE WHEN field.has_action_source THEN 'WHERE action_source IS DISTINCT FROM ''contextAction''' ELSE '' END,
          (SELECT udt_name FROM information_schema.columns WHERE table_schema = 'public'
            AND table_name = field.table_name AND column_name = 'custom_scheme')::regtype
        ) USING has_privacy_page;
      END LOOP;

      FOR field IN
        SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND data_type = 'jsonb'
      LOOP
        EXECUTE format(
          'UPDATE public.%1$I SET %2$I = pg_temp.retire_document_rich_links(%2$I, $1)
            WHERE %2$I ? ''root'' AND %2$I IS DISTINCT FROM pg_temp.retire_document_rich_links(%2$I, $1)',
          field.table_name, field.column_name
        ) USING has_privacy_page;
      END LOOP;
    END
    $migration$;
  `)
}

const createPathShiftFunction = sql`
  CREATE FUNCTION pg_temp.shift_removed_document_path(
    owner text, owner_id integer, parent_path text, removed_position integer, shift_blocks boolean
  ) RETURNS void LANGUAGE plpgsql AS $function$
  DECLARE block_table text;
  BEGIN
    EXECUTE format(
      'DELETE FROM public.%I WHERE parent_id = $1 AND starts_with(path, $2 || ''.'' || $3 || ''.'')',
      owner || '_rels'
    ) USING owner_id, parent_path, removed_position;
    EXECUTE format(
      'UPDATE public.%I AS relation SET path = $2 || ''.'' || (position.index - 1) || ''.'' ||
          substring(path FROM length($2) + length(position.index::text) + 3)
       FROM (
         SELECT id, split_part(substring(path FROM length($2) + 2), ''.'', 1)::integer AS index
         FROM public.%I WHERE parent_id = $1 AND starts_with(path, $2 || ''.'')
       ) AS position
       WHERE relation.id = position.id AND position.index > $3',
      owner || '_rels', owner || '_rels'
    ) USING owner_id, parent_path, removed_position;

    IF NOT shift_blocks THEN RETURN; END IF;

    FOR block_table IN
      SELECT columns.table_name FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name = '_path'
        AND starts_with(columns.table_name, owner || '_blocks_')
    LOOP
      EXECUTE format(
        'UPDATE public.%I SET _order = _order - 1
          WHERE _parent_id = $1 AND _path = $2 AND _order > $3 + 1', block_table
      ) USING owner_id, parent_path, removed_position;
      EXECUTE format(
        'UPDATE public.%I AS block SET _path = $2 || ''.'' || (position.index - 1) || ''.'' ||
            substring(_path FROM length($2) + length(position.index::text) + 3)
         FROM (
           SELECT id, split_part(substring(_path FROM length($2) + 2), ''.'', 1)::integer AS index
           FROM public.%I WHERE _parent_id = $1 AND starts_with(_path, $2 || ''.'')
         ) AS position
         WHERE block.id = position.id AND position.index > $3',
        block_table, block_table
      ) USING owner_id, parent_path, removed_position;
    END LOOP;
  END
  $function$;
`

type ArrayEntry = {
  id: number | string
  _parent_id: number | string
  _order: number
  owner_id: number
  parent_path: string
}

async function retireDocumentListings(
  db: MigrationDatabase,
  owner: string,
  retiredPageID: number | null,
): Promise<void> {
  const listing = sql.identifier(`${owner}_blocks_listing`)
  const source = sql.identifier(`${owner}_blocks_listing_sources`)
  const relation = sql.identifier(`${owner}_rels`)
  const items = sql.identifier(`${owner}_blocks_listing_items`)
  const conditions = sql.identifier(`${owner}_blocks_listing_conditions`)
  const isTemplate = owner === 'page_templates' || owner === '_page_templates_v'

  const blockPath = sql`block._path || '.' || (block._order - 1)`
  const rows = await db.execute<ArrayEntry>(sql`
    SELECT item.id, item._parent_id, item._order, block._parent_id AS owner_id,
           ${blockPath} || '.items' AS parent_path
    FROM ${items} AS item JOIN ${listing} AS block ON block.id = item._parent_id
    JOIN ${relation} AS relation ON relation.parent_id = block._parent_id
      AND relation.path = ${blockPath} || '.items.' || (item._order - 1) || '.item'
    WHERE relation.documents_id IS NOT NULL OR relation.pages_id = ${retiredPageID}
    ORDER BY item._parent_id, item._order DESC
  `)
  const affectedManualListings = [...new Set(rows.rows.map((row) => row._parent_id))]
  await removeEntries(db, owner, items, rows.rows)

  const removedConditions = await db.execute<ArrayEntry>(sql`
    SELECT condition.id, condition._parent_id, condition._order, block._parent_id AS owner_id,
           ${blockPath} || '.conditions' AS parent_path
    FROM ${conditions} AS condition JOIN ${listing} AS block ON block.id = condition._parent_id
    WHERE (condition.field = 'relatedTo' AND condition.related_target_mode = 'selected' AND EXISTS (
      SELECT 1 FROM ${relation} AS relation WHERE relation.parent_id = block._parent_id
        AND (relation.documents_id IS NOT NULL OR relation.pages_id = ${retiredPageID})
        AND relation.path = ${blockPath} || '.conditions.' || (condition._order - 1) || '.relatedTargetValue'
    )) OR (condition.field IN ('significantDate', 'topic', 'tagGroup', 'tag', 'relatedTo')
      AND EXISTS (SELECT 1 FROM ${source} WHERE parent_id = block.id AND value = 'documents')
      AND NOT EXISTS (
        SELECT 1 FROM ${source} WHERE parent_id = block.id AND (
          (condition.field = 'significantDate' AND value IN ('posts', 'events'))
          OR (condition.field IN ('topic', 'tagGroup', 'tag') AND value IN ('pages', 'posts', 'events', 'event-cycles'))
          OR (condition.field = 'relatedTo' AND value IN ('pages', 'posts', 'events', 'event-cycles', 'locations'))
        )
      )
    )
    ORDER BY condition._parent_id, condition._order DESC
  `)
  await removeEntries(db, owner, conditions, removedConditions.rows)

  const retiredFieldBlocks = sql.identifier(`${owner}_blocks_current_item_field`)
  const blockReferences = await db.execute<{
    id: number | string
    owner_id: number
    parent_path: string
    _order: number
    current_item_field: boolean
  }>(sql`
    SELECT * FROM (
    SELECT block.id::text, block._parent_id AS owner_id, block._path AS parent_path, block._order,
           false AS current_item_field
    FROM ${listing} AS block
    WHERE (block.selection_mode = 'filters' AND EXISTS (
      SELECT 1 FROM ${source} WHERE parent_id = block.id AND value = 'documents'
    ) AND NOT EXISTS (
      SELECT 1 FROM ${source} WHERE parent_id = block.id AND value <> 'documents'
    ))
    OR (block.selection_mode = 'manual' AND block.id::text = ANY(
      ARRAY[${sql.join(
        affectedManualListings.map((id) => sql`${String(id)}`),
        sql`, `,
      )}]::text[]
    ) AND NOT EXISTS (SELECT 1 FROM ${items} WHERE _parent_id = block.id))
    ${
      isTemplate
        ? sql`
    UNION ALL
    SELECT id::text, _parent_id, _path, _order, true FROM ${retiredFieldBlocks}
    WHERE field = 'relatedDocuments'
    `
        : sql``
    }
    ) AS removed_blocks
    ORDER BY length(parent_path) DESC, parent_path, _order DESC
  `)
  for (const block of blockReferences.rows) {
    const table = block.current_item_field ? retiredFieldBlocks : listing
    await db.execute(sql`DELETE FROM ${table} WHERE id::text = ${block.id}`)
    await db.execute(sql`
      SELECT pg_temp.shift_removed_document_path(
        ${owner}, ${block.owner_id}, ${block.parent_path}, ${block._order - 1}, true
      )
    `)
  }
  await db.execute(sql`DELETE FROM ${source} WHERE value = 'documents'`)
}

async function removeEntries(
  db: MigrationDatabase,
  owner: string,
  table: ReturnType<typeof sql.identifier>,
  entries: ArrayEntry[],
): Promise<void> {
  for (const entry of entries) {
    await db.execute(sql`DELETE FROM ${table} WHERE id = ${entry.id}`)
    await db.execute(sql`
      UPDATE ${table} SET _order = _order - 1 WHERE _parent_id = ${entry._parent_id} AND _order > ${entry._order}
    `)
    await db.execute(sql`
      SELECT pg_temp.shift_removed_document_path(
        ${owner}, ${entry.owner_id}, ${entry.parent_path}, ${entry._order - 1}, false
      )
    `)
  }
}
