import {
  postgresAdapter,
  sql,
  type MigrateUpArgs,
  type PostgresAdapter,
} from '@payloadcms/db-postgres'
import { drizzle } from '@payloadcms/db-postgres/drizzle/node-postgres'
import { isDeepStrictEqual } from 'node:util'
import type { FlattenedBlock, FlattenedField } from 'payload'

import { frozenBlockLayoutPayload } from './frozen-block-layout-schema'

const layoutOwners = [
  'pages',
  'posts',
  'events',
  'event-cycles',
  'partners',
  'page-templates',
  'homepage-sections',
] as const
const layoutStorage = layoutOwners.flatMap((owner) =>
  [false, true].map((version) => {
    const table = owner.replaceAll('-', '_')
    return { owner, version, name: version ? `_${table}_v` : table }
  }),
)

type LayoutOwner = (typeof layoutOwners)[number]
type LayoutRecord = { id: number | string; version?: Record<string, unknown> } & Record<
  string,
  unknown
>

function layoutFields(owner: LayoutOwner) {
  if (owner === 'page-templates') return ['hero', 'informationPanel', 'content']
  if (owner === 'event-cycles') return ['layout', 'eventDefaults.layout']
  return ['layout']
}

function columnName(field: string, version: boolean): string {
  return (
    (version ? 'version_' : '') +
    field.replaceAll('.', '_').replace(/[A-Z]/g, (letter) => '_' + letter.toLowerCase())
  )
}

// Payload 3.90 supplies a Drizzle transaction to migrations. Bind both schema readers
// to its checked-out connection so uncommitted rows and DDL are visible to both.
async function migrationReader(
  { db, payload, req }: MigrateUpArgs,
  blocksAsJSON: boolean,
  schemaPayload = payload,
) {
  const transactionID = await req.transactionID
  if (transactionID == null || payload.db.sessions?.[transactionID]?.db !== db) {
    throw new Error('Block conversion requires the active Payload migration transaction.')
  }
  type PoolClient = InstanceType<PostgresAdapter['pg']['Client']>
  const { session } = db as unknown as { session?: { client?: PoolClient } }
  if (!session?.client || typeof session.client !== 'object' || !('query' in session.client)) {
    throw new Error('The PostgreSQL migration transaction does not expose its client.')
  }
  const reader = postgresAdapter({ blocksAsJSON, push: false, pool: {} }).init({
    payload: schemaPayload,
  })
  await reader.init?.()
  reader.drizzle = drizzle({ client: session.client, schema: reader.schema })
  return reader
}

// This is needed by historical migrations that use the Local API before the
// JSON columns have been created. Reuse the active transaction and its client.
export async function withRelationalBlockAdapter<T>(
  args: MigrateUpArgs,
  run: () => Promise<T>,
): Promise<T> {
  const { payload, req } = args
  const adapter = payload.db
  if (!adapter.blocksAsJSON) return run()
  const reader = await migrationReader(args, false)
  const transactionID = await req.transactionID
  const session = transactionID == null ? undefined : adapter.sessions?.[transactionID]
  if (transactionID == null || !session) throw new Error('Missing legacy migration transaction.')
  reader.sessions[transactionID] = {
    ...session,
    db: reader.drizzle,
  } as PostgresAdapter['sessions'][string]
  payload.db = reader as unknown as typeof adapter
  try {
    return await run()
  } finally {
    payload.db = adapter
  }
}

async function readBatch(
  reader: PostgresAdapter,
  owner: LayoutOwner,
  version: boolean,
  ids: number[],
): Promise<LayoutRecord[]> {
  const options = { limit: ids.length, sort: 'id', pagination: false, where: { id: { in: ids } } }
  if (owner === 'homepage-sections') {
    if (version)
      return (await reader.findGlobalVersions({ ...options, global: owner })).docs as LayoutRecord[]
    const records: LayoutRecord[] = []
    for (const id of ids)
      records.push(
        (await reader.findGlobal({ slug: owner, where: { id: { equals: id } } })) as LayoutRecord,
      )
    return records
  }
  if (version)
    return (await reader.findVersions({ ...options, collection: owner })).docs as LayoutRecord[]
  return (await reader.find({ ...options, collection: owner })).docs as LayoutRecord[]
}

function readLayout(document: LayoutRecord, version: boolean, field: string): unknown {
  let value: unknown = version ? document.version : document
  for (const segment of field.split('.')) {
    if (value == null) return value
    if (typeof value !== 'object') throw new Error('Invalid parent of layout field ' + field)
    value = (value as Record<string, unknown>)[segment]
  }
  return value
}

function relationalLayout(document: LayoutRecord, version: boolean, field: string): unknown {
  const value = readLayout(document, version, field)
  // Relational storage omits a blocks field when it has no rows. Payload exposes it as [].
  return value === undefined ? [] : (JSON.parse(JSON.stringify(value)) as unknown)
}

// Payload's relational reader can omit a row whose stored path no longer exists.
// Comparing its output to JSON alone would accept that loss. Check the physical
// block rows against their original positions before accepting a batch.
async function verifyRelationalBlockPaths(
  db: MigrateUpArgs['db'],
  blockTables: string[],
  records: LayoutRecord[],
  version: boolean,
): Promise<void> {
  const byID = new Map(records.map((record) => [record.id, record]))
  const parentIDs = sql.join(
    records.map((record) => sql`${record.id}`),
    sql`, `,
  )
  const queries = blockTables.map(
    (name) => sql`
    SELECT ${name}::text AS source, _parent_id AS parent, _path AS path, _order AS ordinal,
      ${version ? sql`COALESCE(_uuid, id::text)` : sql`id::text`} AS id
    FROM ${sql.identifier(name)} WHERE _parent_id IN (${parentIDs})
  `,
  )
  const { rows } = await db.execute<{
    source: string
    parent: number
    path: string
    position: number
    id: string
    tied: boolean
  }>(sql`
    SELECT source, parent, path, id,
      (row_number() OVER (PARTITION BY parent, path ORDER BY ordinal) - 1)::integer AS position,
      count(*) OVER (PARTITION BY parent, path, ordinal) > 1 AS tied
    FROM (${sql.join(queries, sql` UNION ALL `)}) AS blocks
  `)
  for (const row of rows) {
    const path = row.path + '.' + row.position
    const record = byID.get(row.parent)
    const block = record && readLayout(record, false, path)
    if (
      !block ||
      typeof block !== 'object' ||
      !('id' in block) ||
      String(block.id) !== row.id ||
      row.tied
    ) {
      throw new Error(`Unmapped relational block: ${row.source} parent=${row.parent}, path=${path}`)
    }
  }
}

function blockRelationPredicate(fields: string[], version: boolean) {
  return sql.join(
    fields.map((field) => sql`starts_with(path, ${(version ? 'version.' : '') + field + '.'})`),
    sql` OR `,
  )
}

type RelationshipMismatches = { count: number; examples: string[] }

// A missing value at a supported relationship field is a mismatch. Only accept
// a path that cannot address a field in this version of the reconstructed layout.
function isOrphanedRelationshipPath(
  document: LayoutRecord,
  path: string,
  version: boolean,
  fields: FlattenedField[],
  blocks: Readonly<Record<string, FlattenedBlock>>,
): boolean {
  const segments = path.split('.')
  if (!segments.every((segment) => /^(?:[A-Za-z_]\w*|0|[1-9]\d*)$/.test(segment))) {
    return false
  }
  if (version && segments.shift() !== 'version') return false
  let value: unknown = version ? document.version : document
  for (let index = 0; index < segments.length; index++) {
    const segment = segments[index]
    if (value != null && (typeof value !== 'object' || Array.isArray(value))) return false
    const field = fields.find(({ name }) => name === segment)
    if (!field) return true
    value = (value as Record<string, unknown> | null | undefined)?.[segment]
    if (field.type === 'group' || field.type === 'tab') {
      fields = field.flattenedFields
      continue
    }
    if (field.type !== 'array' && field.type !== 'blocks') return false
    const rowIndex = segments[++index]
    if (rowIndex === undefined || !/^\d+$/.test(rowIndex) || index === segments.length - 1)
      return false
    if (value == null) return true
    if (!Array.isArray(value)) return false
    value = value[Number(rowIndex)] as unknown
    if (value === undefined) return true
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    if (field.type === 'array') {
      fields = field.flattenedFields
      continue
    }
    if (!('blockType' in value) || typeof value.blockType !== 'string') return false
    const blockType = value.blockType
    const block = (field.blockReferences ?? field.blocks)
      .map((candidate) => (typeof candidate === 'string' ? blocks[candidate] : candidate))
      .find((candidate) => candidate?.slug === blockType)
    if (!block) return false
    fields = block.flattenedFields
  }
  return false
}

async function checkBlockRelationships(
  db: MigrateUpArgs['db'],
  name: string,
  fields: string[],
  version: boolean,
  records: LayoutRecord[],
  schemaFields: FlattenedField[],
  blocks: Readonly<Record<string, FlattenedBlock>>,
  mismatches: Map<string, RelationshipMismatches>,
  orphanedRelationships: Record<string, number>,
) {
  const relationTable = sql.identifier(name + '_rels')
  const ids = sql.join(
    records.map((record) => sql`${record.id}`),
    sql`, `,
  )
  const result = await db.execute<{
    parent_id: number
    path: string
    targets: Record<string, number>[]
  }>(sql`
    SELECT parent_id, path, jsonb_agg(jsonb_strip_nulls(to_jsonb(r) - ARRAY['id','order','parent_id','path']) ORDER BY "order",id) AS targets
    FROM ${relationTable} r WHERE parent_id IN (${ids}) AND (${blockRelationPredicate(fields, version)})
    GROUP BY parent_id,path
  `)
  const byID = new Map(records.map((record) => [record.id, record]))
  for (const row of result.rows) {
    const document = byID.get(row.parent_id)
    const field = document && readLayout(document, false, row.path)
    const values = Array.isArray(field) ? field : [field]
    const targets = row.targets.flatMap((target) => Object.entries(target))
    if (
      row.targets.some((target) => Object.keys(target).length !== 1) ||
      targets.length !== values.filter((value) => value != null).length ||
      targets.some(([column, id], index) => {
        const value = values[index]
        if (typeof value === 'object' && value !== null)
          return (
            value.value !== id ||
            value.relationTo !== column.replace(/_id$/, '').replaceAll('_', '-')
          )
        return value !== id
      })
    ) {
      const sourceTable = name + '_rels'
      if (
        document &&
        field == null &&
        row.targets.every((target) => Object.keys(target).length === 1) &&
        isOrphanedRelationshipPath(document, row.path, version, schemaFields, blocks)
      ) {
        orphanedRelationships[sourceTable] =
          (orphanedRelationships[sourceTable] ?? 0) + row.targets.length
        continue
      }
      const summary = mismatches.get(name) ?? { count: 0, examples: [] }
      summary.count++
      if (summary.examples.length < 5)
        summary.examples.push(`parent=${row.parent_id}, path=${row.path}`)
      mismatches.set(name, summary)
    }
  }
}

async function removeRelationalStorage(
  db: MigrateUpArgs['db'],
  relational: PostgresAdapter,
  json: PostgresAdapter,
) {
  const obsoleteTables: string[] = []
  for (const { owner, version, name } of layoutStorage) {
    obsoleteTables.push(
      ...Object.keys(relational.rawTables).filter(
        (table) => table.startsWith(name + '_blocks_') && !json.rawTables[table],
      ),
    )
    const relations = name + '_rels'
    const table = sql.identifier(relations)
    await db.execute(
      sql`DELETE FROM ${table} WHERE ${blockRelationPredicate(layoutFields(owner), version)}`,
    )
    const surviving = json.rawTables[relations]
    if (!surviving) {
      const residual = await db.execute(sql`SELECT 1 FROM ${table} LIMIT 1`)
      if (residual.rows.length) throw new Error('Unexpected relationships in ' + relations)
      obsoleteTables.push(relations)
      continue
    }
    const removed = Object.entries(relational.rawTables[relations].columns)
      .filter(([key]) => !surviving.columns[key])
      .map(([, column]) => sql.identifier(column.name))
    if (!removed.length) continue
    const residual = await db.execute(
      sql`SELECT 1 FROM ${table} WHERE ${sql.join(
        removed.map((column) => sql`${column} IS NOT NULL`),
        sql` OR `,
      )} LIMIT 1`,
    )
    if (residual.rows.length)
      throw new Error('Unexpected relationship outside block fields in ' + relations)
    await db.execute(
      sql`ALTER TABLE ${table} ${sql.join(
        removed.map((column) => sql`DROP COLUMN ${column}`),
        sql`, `,
      )}`,
    )
  }
  // Unexpected dependants must abort the conversion.
  await db.execute(
    sql`DROP TABLE ${sql.join(
      obsoleteTables.map((name) => sql.identifier(name)),
      sql`, `,
    )} RESTRICT`,
  )
  const obsoleteEnums = Object.keys(relational.enums)
    .filter((name) => !json.enums[name])
    .map((name) => sql.identifier(name))
  if (obsoleteEnums.length)
    await db.execute(sql`DROP TYPE ${sql.join(obsoleteEnums, sql`, `)} RESTRICT`)
  return obsoleteTables.length
}

// Run with writes quiesced. The caller owns the transaction and commits only after validation.
export async function convertBlockLayoutStorage(args: MigrateUpArgs): Promise<{
  documents: number
  versions: number
  removedTables: number
  orphanedRelationships: Record<string, number>
}> {
  const { db } = args
  const schema = frozenBlockLayoutPayload(args.payload)
  const relational = await migrationReader(args, false, schema)
  const json = await migrationReader(args, true, schema)
  const counts = { documents: 0, versions: 0 }
  const mismatches = new Map<string, RelationshipMismatches>()
  const orphanedRelationships: Record<string, number> = {}
  // Direct block updates and relationship writes can bypass the owner row. Keep
  // the source fixed through verification and removal, on the same transaction.
  const sourceTables = Object.keys(relational.rawTables)
    .filter((table) =>
      layoutStorage.some(
        ({ name }) =>
          table === name || table === name + '_rels' || table.startsWith(name + '_blocks_'),
      ),
    )
    .sort()
    .map((name) => sql.identifier(name))
  await db.execute(sql`LOCK TABLE ${sql.join(sourceTables, sql`, `)} IN SHARE ROW EXCLUSIVE MODE`)
  for (const { owner, version, name } of layoutStorage) {
    const fields = layoutFields(owner)
    const schemaFields =
      owner === 'homepage-sections'
        ? schema.globals.config.find(({ slug }) => slug === owner)?.flattenedFields
        : schema.collections[owner].config.flattenedFields
    if (!schemaFields) throw new Error('Missing layout field configuration for ' + owner)
    const table = sql.identifier(name)
    const columns = fields.map((field) => sql.identifier(columnName(field, version)))
    await db.execute(
      sql`ALTER TABLE ${table} ${sql.join(
        columns.map((column, index) => {
          const definition = Object.values(json.rawTables[name].columns).find(
            (candidate) => candidate.name === columnName(fields[index], version),
          )
          if (!definition || definition.type !== 'jsonb')
            throw new Error('Missing JSONB field in ' + name)
          const defaultValue =
            definition.default === undefined
              ? sql.empty()
              : sql`DEFAULT ${JSON.stringify(definition.default)}::jsonb`.inlineParams()
          return sql`ADD COLUMN ${column} jsonb ${defaultValue}`
        }),
        sql`, `,
      )}`,
    )
    const blockTables = Object.values(relational.rawTables)
      .filter(
        (candidate) =>
          candidate.name.startsWith(name + '_blocks_') &&
          Object.values(candidate.columns).some((column) => column.name === '_path'),
      )
      .map((candidate) => candidate.name)
    let cursor: number | undefined
    while (true) {
      const batch = await db.execute<{ id: number }>(
        sql`SELECT id FROM ${table} ${cursor === undefined ? sql.empty() : sql`WHERE id > ${cursor}`} ORDER BY id LIMIT 50`,
      )
      const ids = batch.rows.map((row) => row.id)
      if (!ids.length) break
      const source = await readBatch(relational, owner, version, ids)
      if (
        !isDeepStrictEqual(
          source.map((row) => row.id),
          ids,
        )
      )
        throw new Error('Missing relational records in ' + name)
      await verifyRelationalBlockPaths(db, blockTables, source, version)
      for (const record of source) {
        const assignments = fields.map((field, index) => {
          const value = relationalLayout(record, version, field)
          return sql`${columns[index]} = ${value == null ? null : JSON.stringify(value)}::jsonb`
        })
        await db.execute(
          sql`UPDATE ${table} SET ${sql.join(assignments, sql`, `)} WHERE id = ${record.id}`,
        )
      }
      const target = await readBatch(json, owner, version, ids)
      for (const [index, record] of source.entries()) {
        const copied = target[index]
        for (const field of fields) {
          if (
            !copied ||
            copied.id !== record.id ||
            !isDeepStrictEqual(
              relationalLayout(record, version, field),
              readLayout(copied, version, field),
            )
          ) {
            throw new Error(`Block conversion mismatch: ${name} id=${record.id}, field=${field}`)
          }
        }
      }
      await checkBlockRelationships(
        db,
        name,
        fields,
        version,
        target,
        schemaFields,
        schema.blocks,
        mismatches,
        orphanedRelationships,
      )
      counts[version ? 'versions' : 'documents'] += source.length
      cursor = ids[ids.length - 1]
    }
  }
  if (mismatches.size) {
    const details = Array.from(
      mismatches,
      ([table, summary]) => `${table}: ${summary.count} (${summary.examples.join('; ')})`,
    )
    throw new Error('Unmapped block relationship paths. ' + details.join(' | '))
  }
  const removedTables = await removeRelationalStorage(db, relational, json)
  return { ...counts, removedTables, orphanedRelationships }
}
