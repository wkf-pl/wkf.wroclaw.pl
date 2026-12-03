import { sql } from '@payloadcms/db-postgres'
import {
  APIError,
  commitTransaction,
  initTransaction,
  killTransaction,
  type PayloadRequest,
} from 'payload'

import { invalidateListings } from '@/modules/cache/invalidate-public-data'
import { skipPublicCacheInvalidationContextKey } from '@/modules/cache/public-data-cache'
import { getTransactionExecutor } from '@/modules/content/lock-content-owners'
import { formatSlug } from '@/modules/content/slug'
import {
  maximumTagBatchInputLength,
  maximumTags,
  normalizeTagName,
  validateTagName,
} from '@/modules/content/tag-batch-names'

function parseTagNames(value: unknown): string[] {
  const rawNames =
    typeof value === 'string' && value.length <= maximumTagBatchInputLength
      ? value.split(/[,\n\r]+/)
      : value
  if (
    !Array.isArray(rawNames) ||
    (Array.isArray(value) && rawNames.length > maximumTags) ||
    !rawNames.every(
      (name): name is string =>
        typeof name === 'string' && name.length <= maximumTagBatchInputLength,
    )
  ) {
    throw new APIError('Podaj listę zawierającą najwyżej 100 tagów po 200 znaków.', 400)
  }

  const names = rawNames.map((name) => name.trim()).filter(Boolean)
  if (!names.length) throw new APIError('Wpisz co najmniej jedną nazwę tagu.', 400)
  if (names.length > maximumTags) throw new APIError('Dodaj najwyżej 100 tagów naraz.', 400)

  const uniqueNames = new Set<string>()
  for (const name of names) {
    const error = validateTagName(name)
    if (error) throw new APIError(error, 400)
    const normalizedName = normalizeTagName(name)
    if (uniqueNames.has(normalizedName)) {
      throw new APIError(`Tag „${name}” występuje na liście więcej niż raz.`, 400)
    }
    uniqueNames.add(normalizedName)
  }

  return names
}

async function pickTagSlug(
  req: PayloadRequest,
  groupSlug: string,
  baseSlug: string,
): Promise<string> {
  let candidate = baseSlug
  let suffix = 1
  while (true) {
    const existing = await req.payload.find({
      collection: 'tags',
      depth: 0,
      limit: 1,
      pagination: false,
      req,
      select: { slug: true },
      where: { slug: { equals: candidate } },
    })
    if (!existing.docs.length) return candidate
    candidate = `${groupSlug}-${baseSlug}${suffix === 1 ? '' : `-${suffix}`}`
    suffix += 1
  }
}

export async function createTagBatch(req: PayloadRequest): Promise<Response> {
  const input: unknown = await req.json?.().catch(() => null)
  if (!input || typeof input !== 'object' || !('group' in input) || !('names' in input)) {
    throw new APIError('Wybierz grupę i podaj listę tagów.', 400)
  }
  const { group: groupId } = input
  if (
    typeof groupId !== 'number' ||
    !Number.isInteger(groupId) ||
    groupId <= 0 ||
    groupId > 2_147_483_647
  ) {
    throw new APIError('Wybierz grupę tagów.', 400)
  }
  const names = parseTagNames(input.names)

  const startedTransaction = await initTransaction(req)
  try {
    const execute = await getTransactionExecutor(req)
    // Keep the duplicate and slug checks consistent with concurrent writes to tags.
    await execute(sql`LOCK TABLE tags IN SHARE ROW EXCLUSIVE MODE`)
    const group = await req.payload.findByID({
      collection: 'tag-groups',
      id: groupId,
      depth: 0,
      disableErrors: true,
      overrideAccess: false,
      req,
      select: { slug: true },
    })
    if (!group) throw new APIError('Wybrana grupa tagów nie istnieje.', 400)

    const { docs } = await req.payload.find({
      collection: 'tags',
      depth: 0,
      pagination: false,
      req,
      select: { name: true },
      where: { group: { equals: groupId } },
    })
    const existingNames = new Set(docs.map(({ name }) => normalizeTagName(name)))
    const duplicates = names.filter((name) => existingNames.has(normalizeTagName(name)))
    if (duplicates.length) {
      throw new APIError(`Tagi istnieją już w wybranej grupie: ${duplicates.join(', ')}.`, 409)
    }

    for (const name of names) {
      const slug = await pickTagSlug(req, group.slug, formatSlug(name))
      await req.payload.create({
        collection: 'tags',
        context: { [skipPublicCacheInvalidationContextKey]: true },
        data: { group: groupId, name, slug },
        overrideAccess: false,
        req,
      })
    }
    if (startedTransaction) await commitTransaction(req)
  } catch (error) {
    if (startedTransaction) await killTransaction(req)
    throw error
  }

  invalidateListings()
  return Response.json({ created: names.length }, { status: 201 })
}
