import { sql, type MigrateUpArgs } from '@payloadcms/db-postgres'

const referenceTargets = {
  'event-cycles': 'event_cycles',
  events: 'events',
  locations: 'locations',
  media: 'media',
  'member-profiles': 'member_profiles',
  pages: 'pages',
  partners: 'partners',
  posts: 'posts',
  'tag-groups': 'tag_groups',
  tags: 'tags',
  topics: 'topics',
} as const

type ReferenceTarget = keyof typeof referenceTargets
type Rule = [
  block: string,
  array: string | null,
  field: string,
  shape: 'scalar' | 'list' | 'polymorphic',
  target: ReferenceTarget,
]

const linkFields = [
  ['event', 'events'],
  ['eventCycle', 'event-cycles'],
  ['page', 'pages'],
  ['partner', 'partners'],
  ['post', 'posts'],
  ['tag', 'tags'],
  ['topic', 'topics'],
] as const
const listingItemTargets = [
  'event-cycles',
  'events',
  'locations',
  'member-profiles',
  'pages',
  'partners',
  'posts',
] as const

// These are the relationship fields of the layouts converted by the original JSONB migration.
// A block discriminator and a schema field are both needed: JSON fields can contain arbitrary data.
const referenceRules: Rule[] = [
  ...(
    [
      ['actionLinks', 'items'],
      ['card', 'links'],
      ['tabs', 'footerItems'],
      ['tabs', 'headerLeftItems'],
      ['tabs', 'headerRightItems'],
    ] as const
  ).flatMap(([block, array]) =>
    linkFields.map(([field, target]): Rule => [block, array, field, 'scalar', target]),
  ),
  ...['attachments', 'mediaGallery'].flatMap((block): Rule[] => [
    [block, 'items', 'media', 'scalar', 'media'],
    [block, null, 'tag', 'scalar', 'tags'],
    [block, null, 'topic', 'scalar', 'topics'],
  ]),
  ...[
    'attachments',
    'columnLayout',
    'contentCalendar',
    'infoColumns',
    'infoGroup',
    'listing',
    'mediaGallery',
    'richText',
    'sectionGroup',
  ].map((block): Rule => [block, null, 'surfaceImage', 'scalar', 'media']),
  ['card', null, 'destinationPage', 'scalar', 'pages'],
  ['card', null, 'image', 'scalar', 'media'],
  ['columnLayout', 'columns', 'surfaceImage', 'scalar', 'media'],
  ['contentCalendar', null, 'eventCycle', 'scalar', 'event-cycles'],
  ['contentCalendar', null, 'tag', 'scalar', 'tags'],
  ['contentCalendar', null, 'topic', 'scalar', 'topics'],
  ['infoColumns', 'columns', 'surfaceImage', 'scalar', 'media'],
  ['infoGroup', 'sections', 'surfaceImage', 'scalar', 'media'],
  ['sectionGroup', 'sections', 'surfaceImage', 'scalar', 'media'],
  ['listing', null, 'filterTagGroups', 'list', 'tag-groups'],
  ...listingItemTargets.flatMap((target): Rule[] => [
    ['listing', 'items', 'item', 'polymorphic', target],
    ['listing', 'conditions', 'relatedTargetValue', 'polymorphic', target],
  ]),
  ...(['event-cycles', 'pages', 'tag-groups', 'tags', 'topics'] as const).map((target): Rule => [
    'listing',
    'conditions',
    'relationshipValue',
    'polymorphic',
    target,
  ]),
]

const layoutOwners = {
  pages: ['layout'],
  posts: ['layout'],
  events: ['layout'],
  event_cycles: ['layout', 'event_defaults_layout'],
  partners: ['layout'],
  page_templates: ['hero', 'information_panel', 'content'],
  homepage_sections: ['layout'],
} as const

type Database = MigrateUpArgs['db']

export async function installBlockJSONForeignKeys(db: Database): Promise<void> {
  // PostgreSQL's normal FK machinery arbitrates concurrent writes/deletes. The
  // projection contains one row per target and layout, regardless of its uses.
  const targetColumns = Object.entries(referenceTargets).map(
    ([collection, table]) => sql`
      ${sql.identifier(table + '_id')} integer GENERATED ALWAYS AS
        (CASE WHEN target = ${collection} THEN target_id END) STORED
        REFERENCES public.${sql.identifier(table)} (id) ON DELETE CASCADE
    `,
  )
  await db.execute(
    sql`
    CREATE TABLE public._block_layout_references (
      owner_table text NOT NULL,
      owner_id integer NOT NULL,
      layout_column text NOT NULL,
      target text NOT NULL CHECK (target IN (${sql.join(
        Object.keys(referenceTargets).map((target) => sql`${target}`),
        sql`, `,
      )})),
      target_id integer NOT NULL,
      ${sql.join(targetColumns, sql`, `)},
      PRIMARY KEY (owner_table, owner_id, layout_column, target, target_id)
    )
  `.inlineParams(),
  )
  for (const table of Object.values(referenceTargets)) {
    const column = sql.identifier(table + '_id')
    await db.execute(sql`
      CREATE INDEX ${sql.identifier('_block_layout_references_' + table)}
      ON public._block_layout_references (${column}) WHERE ${column} IS NOT NULL
    `)
  }

  // Traverse only the actual blocks arrays. A path uses zero-based positions.
  // Relationship keys in Lexical, appearance JSON and other arbitrary data stay untouched.
  const rulesSQL = sql.join(
    referenceRules.map(
      (rule) =>
        sql`(${sql.join(
          rule.map((part) => sql`${part}::text`),
          sql`, `,
        )})`,
    ),
    sql`, `,
  )
  await db.execute(
    sql`
    CREATE FUNCTION public.wkf_block_json_references(layout jsonb)
    RETURNS TABLE (path text[], kind text, target text, target_id integer)
    LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE ROWS 16
    SET search_path = pg_catalog, public SET jit = off AS $wkf$
      WITH RECURSIVE blocks(value, path) AS (
        SELECT top.value, ARRAY[(top.position - 1)::text]
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(layout) = 'array' THEN layout END)
          WITH ORDINALITY AS top(value, position)
        UNION ALL
        SELECT child.value, block.path || ARRAY[container.name, (section.position - 1)::text, 'blocks', (child.position - 1)::text]
        FROM blocks block
        CROSS JOIN LATERAL (VALUES (CASE block.value->>'blockType'
          WHEN 'columnLayout' THEN 'columns' WHEN 'sectionGroup' THEN 'sections' WHEN 'tabs' THEN 'tabs'
        END)) AS container(name)
        CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(block.value->container.name) = 'array'
          THEN block.value->container.name END) WITH ORDINALITY AS section(value, position)
        CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(section.value->'blocks') = 'array'
          THEN section.value->'blocks' END) WITH ORDINALITY AS child(value, position)
      ),
      fields AS (
        SELECT
          CASE WHEN rule.array_key IS NULL THEN block.path || ARRAY[rule.field]
               ELSE block.path || ARRAY[rule.array_key, (item.position - 1)::text, rule.field] END AS path,
          rule.kind, rule.target,
          CASE WHEN rule.array_key IS NULL THEN block.value->rule.field ELSE item.value->rule.field END AS value
        FROM blocks block
        JOIN (VALUES ${rulesSQL}) AS rule(block_type, array_key, field, kind, target)
          ON rule.block_type = block.value->>'blockType'
        LEFT JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(block.value->rule.array_key) = 'array'
          THEN block.value->rule.array_key END) WITH ORDINALITY AS item(value, position) ON true
        WHERE rule.array_key IS NULL OR item.position IS NOT NULL
      ), ids AS (
        SELECT field.path, field.kind, field.target, CASE
          WHEN field.kind = 'scalar' THEN field.value
          WHEN field.kind = 'list' THEN item.value
          WHEN field.value->>'relationTo' = field.target THEN field.value->'value'
        END AS value
        FROM fields field
        LEFT JOIN LATERAL jsonb_array_elements(CASE WHEN field.kind = 'list' AND jsonb_typeof(field.value) = 'array'
          THEN field.value END) AS item(value) ON true
      )
      SELECT ids.path, ids.kind, ids.target, (ids.value #>> '{}')::integer
      FROM ids
      WHERE jsonb_typeof(ids.value) IN ('number', 'string') AND (ids.value #>> '{}') ~ '^[0-9]+$'
    $wkf$
  `.inlineParams(),
  )

  await db.execute(sql`
    CREATE FUNCTION public.wkf_sync_block_layout_references()
    RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog, public AS $wkf$
    DECLARE
      column_name text;
      old_layout jsonb;
      new_layout jsonb;
      old_row jsonb;
      new_row jsonb;
    BEGIN
      IF TG_OP = 'DELETE' THEN
        DELETE FROM public._block_layout_references WHERE owner_table = TG_TABLE_NAME AND owner_id = OLD.id;
        RETURN OLD;
      END IF;
      new_row := to_jsonb(NEW);
      IF TG_OP = 'UPDATE' THEN old_row := to_jsonb(OLD); END IF;
      FOREACH column_name IN ARRAY TG_ARGV LOOP
        new_layout := new_row->column_name;
        old_layout := old_row->column_name;
        IF new_layout IS NOT DISTINCT FROM old_layout THEN CONTINUE; END IF;
        WITH stored_before AS MATERIALIZED (
          SELECT DISTINCT target, target_id FROM public.wkf_block_json_references(old_layout)
        ), stored_after AS MATERIALIZED (
          SELECT DISTINCT target, target_id FROM public.wkf_block_json_references(new_layout)
        ), removed AS (
          DELETE FROM public._block_layout_references reference
            WHERE reference.owner_table = TG_TABLE_NAME AND reference.owner_id = NEW.id
              AND reference.layout_column = column_name
              AND (reference.target, reference.target_id) IN (
                SELECT * FROM stored_before EXCEPT SELECT * FROM stored_after
              )
        )
        INSERT INTO public._block_layout_references (owner_table, owner_id, layout_column, target, target_id)
          SELECT TG_TABLE_NAME, NEW.id, column_name, added.target, added.target_id FROM (
              SELECT * FROM stored_after EXCEPT SELECT * FROM stored_before
            ) added;
      END LOOP;
      RETURN NEW;
    END
    $wkf$
  `)

  const targetTableCases = sql.join(
    Object.entries(referenceTargets).map(([target, table]) => sql`WHEN ${target} THEN ${table}`),
    sql` `,
  )
  await db.execute(
    sql`
    CREATE FUNCTION public.wkf_remove_deleted_block_target()
    RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog, public AS $wkf$
    DECLARE
      still_exists boolean;
      current_layout jsonb;
      updated_layout jsonb;
      reference record;
    BEGIN
      -- Normal edits remove projection rows too. Only a vanished target
      -- requires modifying the source layout.
      EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I WHERE id = $1)',
        CASE OLD.target ${targetTableCases} END) INTO still_exists USING OLD.target_id;
      IF still_exists THEN RETURN OLD; END IF;
      EXECUTE format('SELECT %I FROM public.%I WHERE id = $1 FOR NO KEY UPDATE',
        OLD.layout_column, OLD.owner_table) INTO current_layout USING OLD.owner_id;
      updated_layout := current_layout;
      FOR reference IN SELECT DISTINCT path, kind FROM public.wkf_block_json_references(current_layout)
        WHERE target = OLD.target AND target_id = OLD.target_id
      LOOP
        IF reference.kind = 'scalar' THEN
          updated_layout := jsonb_set(updated_layout, reference.path, 'null'::jsonb, false);
        ELSIF reference.kind = 'list' THEN
          updated_layout := jsonb_set(updated_layout, reference.path, COALESCE((
            SELECT jsonb_agg(item.value ORDER BY item.position)
            FROM jsonb_array_elements(updated_layout #> reference.path)
              WITH ORDINALITY AS item(value, position)
            WHERE COALESCE((item.value #>> '{}') !~ ('^0*' || OLD.target_id::text || '$'), true)
          ), '[]'::jsonb), false);
        ELSE
          updated_layout := updated_layout #- reference.path;
        END IF;
      END LOOP;
      IF updated_layout IS DISTINCT FROM current_layout THEN
        EXECUTE format('UPDATE public.%I SET %I = $1 WHERE id = $2', OLD.owner_table, OLD.layout_column)
          USING updated_layout, OLD.owner_id;
      END IF;
      RETURN OLD;
    END
    $wkf$
  `.inlineParams(),
  )
  await db.execute(sql`
    CREATE TRIGGER wkf_remove_deleted_block_target
    AFTER DELETE ON public._block_layout_references FOR EACH ROW
    EXECUTE FUNCTION public.wkf_remove_deleted_block_target()
  `)

  for (const [owner, roots] of Object.entries(layoutOwners)) {
    for (const version of [false, true]) {
      const table = version ? `_${owner}_v` : owner
      const columns = roots.map((root) => (version ? 'version_' + root : root))
      for (const column of columns) {
        await db.execute(sql`
          INSERT INTO public._block_layout_references (owner_table, owner_id, layout_column, target, target_id)
          SELECT DISTINCT ${table}, owner.id, ${column}, reference.target, reference.target_id
          FROM public.${sql.identifier(table)} owner
          CROSS JOIN LATERAL public.wkf_block_json_references(owner.${sql.identifier(column)}) reference
        `)
      }
      await db.execute(
        sql`
        CREATE TRIGGER wkf_sync_block_layout_references
        AFTER INSERT OR UPDATE OF ${sql.join(
          columns.map((name) => sql.identifier(name)),
          sql`, `,
        )} OR DELETE
        ON public.${sql.identifier(table)} FOR EACH ROW
        EXECUTE FUNCTION public.wkf_sync_block_layout_references(${sql.join(
          columns.map((column) => sql`${column}`),
          sql`, `,
        )})
      `.inlineParams(),
      )
    }
  }
}
