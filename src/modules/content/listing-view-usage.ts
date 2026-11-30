import { sql } from '@payloadcms/db-postgres'
import { APIError, type PayloadRequest } from 'payload'

import type { ListingView as ListingViewDocument } from '@/payload-types'

import { layoutColumns } from './layout-storage'
import { getTransactionExecutor } from './lock-content-owners'
import {
  getAttachmentListingFallback,
  getListingViewReference,
  parseListingAppearance,
  resolveListingView,
} from './listing-view'
import { walkContentLeafBlocks } from './walk-content-leaf-blocks'

const owners = {
  pages: { table: 'pages', title: 'title', trash: true },
  posts: { table: 'posts', title: 'title', trash: true },
  events: { table: 'events', title: 'title', trash: true },
  'event-cycles': { table: 'event_cycles', title: 'title', trash: true },
  partners: { table: 'partners', title: 'name', trash: true },
  'page-templates': { table: 'page_templates', title: 'template_key', trash: false },
  'homepage-sections': { table: 'homepage_sections', title: null, trash: false },
} as const

export type ListingUse = {
  key: string
  collection: keyof typeof owners
  id: number | null
  title: string
  path: string
  blockType: ListingBlockType
  pathNames?: Record<number, string>
  status: 'published' | 'draft'
  inTrash: boolean
}

export type ListingViewUsageResult = {
  uses: ListingUse[]
  templates: { id: number; name: string; published: boolean }[]
}

type ViewReference = Pick<ListingViewDocument, 'id' | 'presetKey' | 'settings' | '_status'>

type ListingUseRow = Omit<ListingUse, 'key' | 'pathNames' | 'blockType'> & {
  block_type: ListingBlockType
  block_id: string
  row_id: string
  version: boolean
  version_id: number
  appearance: unknown
  view: string | null
  frame: string | null
  surface: string | null
  surface_image_id: number | null
  surface_horizontal_position: string | null
  surface_vertical_position: string | null
  storage?: {
    column: string
    path: string[]
    block: Record<string, unknown>
    pathNames: Record<number, string>
  }
}

const listingBlockTypes = ['listing', 'attachments'] as const
type ListingBlockType = (typeof listingBlockTypes)[number]

function blockTable(
  collection: keyof typeof owners,
  version: boolean,
  blockType: ListingBlockType,
) {
  const table = owners[collection].table
  return sql.identifier(`${version ? `_${table}_v` : table}_blocks_${blockType}`)
}

function templatePredicate(template: ViewReference, blockType: ListingBlockType) {
  const fallback =
    blockType === 'attachments'
      ? sql`CASE WHEN block.view::text IN ('cards', 'grid') THEN block.view::text ELSE 'compact' END`
      : sql`COALESCE(block.view::text, 'cards')`
  const preset = template.presetKey
    ? sql`OR COALESCE(block.appearance->>'preset', ${fallback}) = ${template.presetKey}`
    : sql.empty()
  const configured =
    blockType === 'attachments'
      ? sql`block.appearance IS NOT NULL AND block.appearance <> 'null'::jsonb AND`
      : sql.empty()
  return sql`${configured} (block.appearance->>'preset' = ${`shared:${template.id}`} ${preset})`
}

async function getUsageExecutor(req: PayloadRequest) {
  return (await req.transactionID)
    ? getTransactionExecutor(req)
    : req.payload.db.drizzle.execute.bind(req.payload.db.drizzle)
}

export async function lockListingViewTemplate(
  req: PayloadRequest,
  id: number,
  mode: 'use' | 'delete',
): Promise<ViewReference | undefined> {
  const execute = await getUsageExecutor(req)
  const lock = !(await req.transactionID)
    ? sql.empty()
    : mode === 'delete'
      ? sql`FOR UPDATE`
      : sql`FOR KEY SHARE`
  const { rows } = await execute(sql`
    SELECT id, preset_key AS "presetKey", settings, _status FROM listing_views
    WHERE id = ${id} ${lock}
  `)
  return rows[0] as ViewReference | undefined
}

function listingOwnersSQL() {
  return Object.entries(owners).flatMap(([collection, config]) =>
    [false, true].map((version) => {
      const ownerTable = sql.identifier(version ? `_${config.table}_v` : config.table)
      const ownerID =
        collection === 'homepage-sections'
          ? sql`NULL::integer`
          : version
            ? sql`owner.parent_id`
            : sql`owner.id`
      const title = config.title
        ? sql`owner.${sql.identifier(`${version ? 'version_' : ''}${config.title}`)}::text`
        : sql`'Sekcje strony głównej'`
      const status = version ? sql`owner.version__status` : sql`owner._status`
      const original =
        config.trash && version
          ? sql`JOIN ${sql.identifier(config.table)} live ON live.id = owner.parent_id`
          : sql.empty()
      const trash = config.trash
        ? version
          ? sql`live.deleted_at IS NOT NULL`
          : sql`owner.deleted_at IS NOT NULL`
        : sql`false`
      const columns = sql`${collection}::text AS collection, ${ownerID} AS id,
        COALESCE(${title}, (${ownerID})::text) AS title, COALESCE(${status}::text, 'draft') AS status,
        ${trash} AS "inTrash", owner.id AS version_id, ${version}::boolean AS version`
      return {
        collection: collection as keyof typeof owners,
        version,
        ownerTable,
        columns,
        original,
        latest: version ? sql`AND owner.latest` : sql.empty(),
      }
    }),
  )
}

async function loadUsageRows(
  req: PayloadRequest,
  template: ViewReference,
): Promise<ListingUseRow[]> {
  if (req.payload.db.blocksAsJSON) return loadJSONUsageRows(req, template)
  const execute = await getUsageExecutor(req)
  const queries = listingOwnersSQL().flatMap(
    ({ collection, version, ownerTable, columns, original, latest }) =>
      listingBlockTypes.map(
        (blockType) => sql`
        SELECT ${columns}, ${blockType}::text AS block_type,
          block._path || '.' || (block._order - 1)::text AS path,
          block.id::text AS row_id,
          ${version ? sql`block._uuid` : sql`block.id`} AS block_id,
          block.appearance, block.view::text, block.frame::text, block.surface::text,
          block.surface_image_id, block.surface_horizontal_position::text, block.surface_vertical_position::text
        FROM ${blockTable(collection, version, blockType)} block
        JOIN ${ownerTable} owner ON owner.id = block._parent_id
        ${original}
        WHERE ${templatePredicate(template, blockType)}
        ${latest}
      `,
      ),
  )
  const { rows } = await execute(sql`
    ${sql.join(queries, sql` UNION ALL `)}
    ORDER BY title, collection, id, path, status, version
  `)
  return rows as ListingUseRow[]
}

type JSONLayoutRow = Pick<
  ListingUseRow,
  'collection' | 'id' | 'title' | 'status' | 'inTrash' | 'version' | 'version_id'
> & {
  layout: unknown
  root: string
  column: string
}

async function loadJSONUsageRows(
  req: PayloadRequest,
  template: ViewReference,
): Promise<ListingUseRow[]> {
  const execute = await getUsageExecutor(req)
  const queries = listingOwnersSQL().flatMap(
    ({ collection, version, ownerTable, columns, original, latest }) =>
      layoutColumns(collection, version).map(({ path, column }) => {
        const layout = sql`owner.${sql.identifier(column)}`
        return sql`
          SELECT ${columns}, ${path}::text AS root,
            ${column}::text AS "column", ${layout} AS layout
          FROM ${ownerTable} owner ${original}
          WHERE jsonb_path_exists(${layout}, 'strict $.** ? (@.blockType == "listing" || @.blockType == "attachments")', '{}', true)
          ${latest}
        `
      }),
  )
  const { rows } = await execute(
    sql`${sql.join(queries, sql` UNION ALL `)} ORDER BY title, collection, id`,
  )
  const matchesByOwner = new Map<string, ListingUseRow[]>()
  for (const { layout, root, column, ...owner } of rows as JSONLayoutRow[]) {
    const key = JSON.stringify([owner.title, owner.collection, owner.id])
    const matches = matchesByOwner.get(key) ?? []
    matchesByOwner.set(key, matches)
    for (const { block, path } of walkContentLeafBlocks(layout, root)) {
      const { blockType, appearance } = block
      if (blockType !== 'listing' && blockType !== 'attachments') continue
      if (blockType === 'attachments' && appearance == null) continue
      const view = typeof block.view === 'string' ? block.view : null
      const preset =
        appearance && typeof appearance === 'object' && 'preset' in appearance
          ? appearance.preset
          : undefined
      const fallback =
        blockType === 'attachments' ? getAttachmentListingFallback(view) : (view ?? 'cards')
      if (
        preset !== `shared:${template.id}` &&
        (!template.presetKey || (preset ?? fallback) !== template.presetKey)
      )
        continue

      const prefixLength = root.split('.').length
      const segments = path.split('.').slice(prefixLength)
      const blockID = typeof block.id === 'string' ? block.id : ''
      matches.push({
        ...owner,
        block_type: blockType,
        block_id: blockID,
        row_id: blockID,
        path: owner.version ? 'version.' + path : path,
        appearance,
        view,
        frame: typeof block.frame === 'string' ? block.frame : null,
        surface: typeof block.surface === 'string' ? block.surface : null,
        surface_image_id: typeof block.surfaceImage === 'number' ? block.surfaceImage : null,
        surface_horizontal_position:
          typeof block.surfaceHorizontalPosition === 'string'
            ? block.surfaceHorizontalPosition
            : null,
        surface_vertical_position:
          typeof block.surfaceVerticalPosition === 'string' ? block.surfaceVerticalPosition : null,
        storage: {
          column,
          path: segments,
          block,
          pathNames: readPathNames(layout, segments, prefixLength),
        },
      })
    }
  }
  // The SQL query sorts owners using the database collation. Preserve the
  // relational path/status ordering within each owner after expanding its JSON.
  return [...matchesByOwner.values()].flatMap((matches) =>
    matches.sort((left, right) => {
      if (left.path !== right.path) return left.path < right.path ? -1 : 1
      if (left.status !== right.status) return left.status === 'draft' ? -1 : 1
      return Number(left.version) - Number(right.version)
    }),
  )
}

function groupUses(rows: ListingUseRow[]) {
  const groups = new Map<string, { use: ListingUse; rows: ListingUseRow[] }>()
  for (const row of rows) {
    const { collection, id, title, status, inTrash, block_id, block_type } = row
    const path = row.version ? row.path.replace(/^version\./, '') : row.path
    const key = JSON.stringify([collection, id, status, block_type, block_id || path])
    const use = { key, collection, id, title, status, inTrash, path, blockType: block_type }
    const group = groups.get(key)
    if (group) {
      group.rows.push(row)
      if (row.version === (status === 'draft')) group.use = use
    } else {
      groups.set(key, { use, rows: [row] })
    }
  }
  return groups
}

async function loadListingPathSource(req: PayloadRequest, row: ListingUseRow, root: string) {
  const { db } = req.payload
  const where = { id: { equals: row.version_id } }
  const select = { [root]: true } as const
  if (row.version) {
    const args = { limit: 1, req, select: { version: select }, where, pagination: false }
    const { docs } =
      row.collection === 'homepage-sections'
        ? await db.findGlobalVersions({ ...args, global: row.collection })
        : await db.findVersions({ ...args, collection: row.collection })
    return docs[0]?.version
  }
  return row.collection === 'homepage-sections'
    ? db.findGlobal({ req, select, slug: row.collection, where })
    : db.findOne({ collection: row.collection, req, select, where })
}

function readPathNames(document: unknown, segments: string[], offset = 0): Record<number, string> {
  const names: Record<number, string> = {}
  let value = document
  for (const [index, segment] of segments.entries()) {
    if (!value || typeof value !== 'object') break
    value = (value as Record<string, unknown>)[segment]
    if (!/^\d+$/.test(segment) || !value || typeof value !== 'object') continue
    const row = value as Record<string, unknown>
    const name = [row.name, row.blockName, row.label].find(
      (candidate): candidate is string => typeof candidate === 'string' && candidate.trim() !== '',
    )
    if (name) names[index + offset] = name.trim()
  }
  return names
}

export async function findListingViewUses(
  req: PayloadRequest,
  template: ViewReference,
): Promise<ListingUse[]> {
  const sources = new Map<string, ReturnType<typeof loadListingPathSource>>()
  const groups = groupUses(await loadUsageRows(req, template))
  return Promise.all(
    [...groups.values()].map(async ({ use, rows }) => {
      const row = rows.find(({ version }) => version === (use.status === 'draft')) ?? rows[0]
      if (row.storage) return { ...use, pathNames: row.storage.pathNames }
      const segments = use.path.split('.')
      const root = segments[0]
      const key = JSON.stringify([row.collection, row.version, row.version_id, root])
      let source = sources.get(key)
      if (!source) {
        source = loadListingPathSource(req, row, root)
        sources.set(key, source)
      }
      return { ...use, pathNames: readPathNames(await source, segments) }
    }),
  )
}

export async function preventDeletingUsedListingView({
  id,
  req,
}: {
  id: number | string
  req: PayloadRequest
}) {
  const template = await lockListingViewTemplate(req, Number(id), 'delete')
  if (template && (await loadUsageRows(req, template)).length) {
    throw new APIError('Szablon jest używany. Zmień lub odłącz go w tabeli „Użycie szablonu”.', 409)
  }
}

export function detachListingView(
  block: Parameters<typeof resolveListingView>[3] & { appearance?: unknown; view?: unknown },
  settings: unknown,
) {
  const { view } = resolveListingView(block.appearance, block.view, settings, block)
  return { preset: 'custom', overrides: view }
}

export async function reassignListingViewUses(
  req: PayloadRequest,
  template: ViewReference,
  keys: string[],
  targetId: number | null,
) {
  const execute = await getTransactionExecutor(req)
  const groups = groupUses(await loadUsageRows(req, template))
  const affectedDocuments = new Map<string, ListingUse>()
  for (const key of new Set(keys)) {
    const group = groups.get(key)
    if (!group) throw new APIError('Lista użyć się zmieniła. Odśwież ją i ponów akcję.', 409)
    for (const row of group.rows) {
      const view =
        row.block_type === 'attachments' ? getAttachmentListingFallback(row.view) : row.view
      const reference = getListingViewReference(row.appearance, view)
      if (
        !reference ||
        ('id' in reference
          ? reference.id !== template.id
          : reference.presetKey !== template.presetKey)
      ) {
        throw new APIError('Lista użyć się zmieniła. Odśwież ją i ponów akcję.', 409)
      }
      const appearance =
        targetId === null
          ? detachListingView(
              {
                appearance: row.appearance,
                view,
                frame: row.frame,
                surface: row.surface,
                surfaceImage: row.surface_image_id,
                surfaceHorizontalPosition: row.surface_horizontal_position,
                surfaceVerticalPosition: row.surface_vertical_position,
              },
              template._status === 'published' ? template.settings : undefined,
            )
          : { ...parseListingAppearance(row.appearance), preset: `shared:${targetId}` }
      const jsonStorage = row.storage
      if (jsonStorage) {
        const ownerTable = owners[row.collection].table
        const table = sql.identifier(row.version ? `_${ownerTable}_v` : ownerTable)
        const column = sql.identifier(jsonStorage.column)
        const path = sql`ARRAY[${sql.join(
          jsonStorage.path.map((segment) => sql`${segment}`),
          sql`, `,
        )}]::text[]`
        // Compare the chosen block at its original position to detect concurrent edits or moves.
        const result = await execute(sql`
          UPDATE ${table}
          SET ${column} = jsonb_set(${column}, ${path} || ARRAY['appearance'], ${JSON.stringify(appearance)}::jsonb)
          WHERE id = ${row.version_id} ${row.version ? sql`AND latest` : sql.empty()}
            AND ${column} #> ${path} = ${JSON.stringify(jsonStorage.block)}::jsonb
          RETURNING id
        `)
        if (result.rows.length !== 1)
          throw new APIError('Lista użyć się zmieniła. Odśwież ją i ponów akcję.', 409)
        continue
      }
      const table = blockTable(row.collection, row.version, row.block_type)
      // Patch the chosen publication or draft without changing which version Payload treats as latest.
      const currentVersion = row.version
        ? sql`AND EXISTS (
            SELECT 1 FROM ${sql.identifier(`_${owners[row.collection].table}_v`)} version
            WHERE version.id = block._parent_id AND version.latest
          )`
        : sql.empty()
      const result = await execute(sql`
        UPDATE ${table} block SET appearance = ${JSON.stringify(appearance)}::jsonb
        WHERE block.id = ${row.row_id} AND block._parent_id = ${row.version_id}
          AND block.appearance IS NOT DISTINCT FROM ${row.appearance == null ? null : JSON.stringify(row.appearance)}::jsonb
          ${currentVersion}
        RETURNING id
      `)
      if (result.rows.length !== 1) {
        throw new APIError('Lista użyć się zmieniła. Odśwież ją i ponów akcję.', 409)
      }
    }
    const { collection, id, status } = group.use
    affectedDocuments.set(JSON.stringify([collection, id, status]), group.use)
  }
  return [...affectedDocuments.values()]
}
