import { createHash } from 'node:crypto'

import { RestError } from '@azure/storage-blob'
import { sql, type MigrateUpArgs } from '@payloadcms/db-postgres'

import type { Page } from '../../src/payload-types'
import { createRichTextDocument } from '../../src/modules/content/rich-text'
import { getStorageContainerClient } from '../../src/storage/get-storage-container-client'

type MigrationDatabase = MigrateUpArgs['db']
type RichText = Extract<NonNullable<Page['layout']>[number], { blockType: 'richText' }>['content']

const statuteSlug = 'statut-wroclawskiego-klubu-fantastyki'
const privacySlug = 'polityka-prywatnosci'

type LegacyDocument = {
  id: number
  author_id: number | null
  filename: string | null
  mime_type: string | null
  prefix: string | null
  uploaded_by_id: number | null
  content: RichText | null
  summary: string | null
  title: string | null
  published_at: string | null
}

export async function migrateDocumentFiles({ db, payload, req }: MigrateUpArgs) {
  const statute = await findPublishedDocument(db, statuteSlug)
  const privacy = await findPublishedDocument(db, privacySlug)
  const {
    rows: [inventory],
  } = await db.execute<{
    has_editorial_content: boolean
    has_statute_alias: boolean
    has_statute_page: boolean
  }>(sql`
    SELECT (
      EXISTS (SELECT 1 FROM documents) OR EXISTS (SELECT 1 FROM document_files)
      OR EXISTS (SELECT 1 FROM _documents_v) OR EXISTS (SELECT 1 FROM pages)
      OR EXISTS (SELECT 1 FROM posts) OR EXISTS (SELECT 1 FROM events)
    ) AS has_editorial_content,
      EXISTS (SELECT 1 FROM url_aliases WHERE slug = 'statut') AS has_statute_alias,
      EXISTS (SELECT 1 FROM pages WHERE slug = 'statut') AS has_statute_page
  `)
  if (!statute && (inventory.has_editorial_content || inventory.has_statute_alias)) {
    throw new Error('Cannot retire Documents without the published WKF statute.')
  }

  const statuteID = statute?.id ?? null
  const privacyDocumentID = privacy?.id ?? null
  let statuteMediaID: number | null = null
  if (statute) {
    if (inventory.has_statute_page)
      throw new Error('The address /statut is occupied by a CMS page.')
    if (inventory.has_statute_alias && !(await legacyAliasTargets(db, 'statut', statute.id))) {
      throw new Error('The existing /statut alias points to a different record.')
    }
    statuteMediaID = await copyPublicPdf(db, statute, 'Statut-WKF')
  }

  const {
    rows: [privacyPage],
  } = await db.execute<{ id: number; is_public: boolean }>(sql`
    SELECT id, _status = 'published' AND deleted_at IS NULL AS is_public
    FROM pages WHERE slug = ${privacySlug}
  `)
  let privacyPageID: number | null = privacyPage?.is_public ? privacyPage.id : null

  if (privacy && !privacyPageID) {
    if (privacyPage)
      throw new Error('The address /polityka-prywatnosci is occupied by an unpublished CMS page.')
    const {
      rows: [alias],
    } = await db.execute<{ id: number }>(sql`
      SELECT id FROM url_aliases WHERE slug = ${privacySlug}
    `)
    if (alias) {
      if (!(await legacyAliasTargets(db, privacySlug, privacy.id))) {
        throw new Error('The alias /polityka-prywatnosci points to a different record.')
      }
      await db.execute(sql`DELETE FROM url_aliases WHERE id = ${alias.id}`)
    }

    const layout: NonNullable<Page['layout']> = []
    const summary = createRichTextDocument(privacy.summary?.trim() ? [privacy.summary] : [])
    const children = [...summary.root.children, ...(privacy.content?.root.children ?? [])]
    if (children.length) {
      layout.push({ blockType: 'richText', content: { root: { ...summary.root, children } } })
    }
    if (privacy.filename) {
      const privacyMediaID = await copyPublicPdf(db, privacy, 'Polityka-prywatnosci-WKF')
      layout.push({
        blockType: 'attachments',
        selectionMode: 'manual',
        view: 'list',
        pageSize: 12,
        items: [{ media: privacyMediaID }],
      })
    }
    if (!layout.length) throw new Error('The published privacy policy has no content or PDF.')
    req.context = {
      ...req.context,
      skipContentListingSync: true,
      skipPublicCacheInvalidation: true,
    }
    const page = await payload.create({
      collection: 'pages',
      data: {
        _status: 'published',
        author: privacy.author_id,
        layout,
        listingExcerpt: privacy.summary,
        publishedAt: privacy.published_at,
        slug: privacySlug,
        title: privacy.title || 'Polityka prywatności',
      },
      overrideAccess: true,
      req,
    })
    privacyPageID = page.id
  }

  if (statute && statuteMediaID !== null) {
    await db.execute(sql`
      UPDATE url_aliases_rels SET documents_id = NULL, media_id = ${statuteMediaID}
      WHERE path = 'target' AND documents_id = ${statute.id}
    `)
    await db.execute(sql`
      WITH inserted AS (
        INSERT INTO url_aliases (slug)
        SELECT 'statut' WHERE NOT EXISTS (SELECT 1 FROM url_aliases WHERE slug = 'statut')
        RETURNING id
      )
      INSERT INTO url_aliases_rels (parent_id, path, media_id)
      SELECT id, 'target', ${statuteMediaID} FROM inserted
    `)
  }
  if (privacyDocumentID !== null && privacyPageID !== null) {
    await db.execute(sql`
      UPDATE url_aliases_rels SET documents_id = NULL, pages_id = ${privacyPageID}
      WHERE path = 'target' AND documents_id = ${privacyDocumentID}
    `)
  }
  await db.execute(sql`
    DELETE FROM url_aliases AS alias USING url_aliases_rels AS relation
    WHERE relation.parent_id = alias.id AND relation.path = 'target' AND relation.documents_id IS NOT NULL
  `)

  const {
    rows: [register],
  } = await db.execute<{ id: number }>(sql`
    SELECT id FROM pages WHERE slug = 'dokumenty'
  `)
  const retiredPageID = register?.id ?? null
  const { rows: files } = await db.execute<{ blob_key: string }>(sql`
    SELECT DISTINCT COALESCE(NULLIF(btrim(prefix, '/'), ''), 'documents') || '/' || filename AS blob_key
    FROM document_files WHERE filename IS NOT NULL ORDER BY blob_key
  `)
  if (files.length) {
    payload.logger.info({
      msg: 'Retired document blobs to remove after deployment verification and backup validation',
      blobKeys: files.map((file) => file.blob_key),
    })
  }

  return { statuteID, privacyDocumentID, privacyPageID, retiredPageID }
}

async function legacyAliasTargets(db: MigrationDatabase, slug: string, documentID: number) {
  const {
    rows: [alias],
  } = await db.execute<{ matches: boolean }>(sql`
    SELECT count(*) = 1 AND bool_and(relation.documents_id IS NOT DISTINCT FROM ${documentID}) AS matches
    FROM url_aliases AS alias JOIN url_aliases_rels AS relation ON alias.id = relation.parent_id
    WHERE alias.slug = ${slug} AND relation.path = 'target'
  `)
  return alias.matches
}

async function findPublishedDocument(
  db: MigrationDatabase,
  slug: string,
): Promise<LegacyDocument | undefined> {
  const { rows } = await db.execute<LegacyDocument>(sql`
    SELECT document.id, document.author_id, document.content, document.title, document.summary,
      document.published_at, file.filename, file.mime_type, file.prefix, file.uploaded_by_id
    FROM documents AS document LEFT JOIN document_files AS file ON file.id = document.primary_file_id
    WHERE document.slug = ${slug} AND document._status = 'published' AND document.deleted_at IS NULL
  `)
  return rows[0]
}

async function copyPublicPdf(
  db: MigrationDatabase,
  document: LegacyDocument,
  filenamePrefix: string,
) {
  if (!document.filename || document.mime_type !== 'application/pdf') {
    throw new Error(`The published document ${document.id} is missing its main PDF.`)
  }

  const container = getStorageContainerClient()
  const sourcePrefix = document.prefix?.replace(/^\/+|\/+$/g, '') || 'documents'
  const source = container.getBlobClient(`${sourcePrefix}/${document.filename}`)
  const bytes = await source.downloadToBuffer()
  if (bytes.subarray(0, 5).toString() !== '%PDF-') {
    throw new Error(`The main file of document ${document.id} is not a PDF.`)
  }

  const checksum = checksumFor(bytes)
  const filename = `${filenamePrefix}-${checksum.slice(0, 16)}.pdf`
  const destination = container.getBlockBlobClient(filename)
  const {
    rows: [existing],
  } = await db.execute<{ id: number; matches_storage_path: boolean }>(sql`
    SELECT id, mime_type = 'application/pdf' AND COALESCE(_objectkey, '') = '' AS matches_storage_path
    FROM media WHERE filename = ${filename}
  `)

  if (existing && !existing.matches_storage_path) {
    throw new Error(`Media filename collision: ${filename}.`)
  }
  if (!existing) {
    try {
      await destination.uploadData(bytes, {
        blobHTTPHeaders: { blobContentType: 'application/pdf' },
        conditions: { ifNoneMatch: '*' },
      })
    } catch (error) {
      if (!(error instanceof RestError && (error.statusCode === 409 || error.statusCode === 412))) {
        throw error
      }
    }
  }
  const copiedBytes = await destination.downloadToBuffer()
  if (checksumFor(copiedBytes) !== checksum) {
    throw new Error(`Checksum mismatch for the Media copy ${filename}.`)
  }
  if (existing) return existing.id

  const title = document.title || filenamePrefix
  const {
    rows: [media],
  } = await db.execute<{ id: number }>(sql`
    INSERT INTO media (filename, mime_type, filesize, alt, description, author_id, uploaded_by_id, url)
    VALUES (${filename}, 'application/pdf', ${bytes.byteLength}, ${title}, ${document.summary || title},
      ${document.author_id}, ${document.uploaded_by_id}, ${`/api/media/file/${filename}`})
    RETURNING id
  `)
  await db.execute(sql`
    INSERT INTO media_rels ("order", parent_id, path, topics_id, tags_id)
    SELECT "order", ${media.id}, path, topics_id, tags_id FROM documents_rels
    WHERE parent_id = ${document.id} AND path IN ('topics', 'tags')
  `)
  return media.id
}

function checksumFor(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}

export async function retireDocumentRegistry(
  db: MigrationDatabase,
  pageID: number | null,
): Promise<void> {
  if (pageID === null) return

  const { rows } = await db.execute(sql`
    SELECT id FROM pages WHERE parent_id = ${pageID}
    UNION ALL SELECT parent_id FROM _pages_v WHERE version_parent_id = ${pageID}
  `)
  if (rows.length)
    throw new Error('Move child pages out of /dokumenty before retiring its registry.')

  await db.execute(sql`
    DELETE FROM url_aliases AS alias USING url_aliases_rels AS relation
    WHERE relation.parent_id = alias.id AND relation.path = 'target' AND relation.pages_id = ${pageID}
  `)
  await db.execute(sql`
    DELETE FROM content_listing_items WHERE source = 'pages' AND source_document_id = ${pageID}
  `)
  await db.execute(sql`DELETE FROM _pages_v WHERE parent_id = ${pageID}`)
  await db.execute(sql`DELETE FROM pages WHERE id = ${pageID}`)
}
