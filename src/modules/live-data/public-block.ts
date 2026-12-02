import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { Payload } from 'payload'

import { publicRequestContext } from '@/modules/content/public-access'
import { walkContentLeafBlocks } from '@/modules/content/walk-content-leaf-blocks'
import {
  getPageTemplateDefinition,
  isPageTemplateID,
} from '@/modules/page-templates/page-template-registry'
import type { LiveDataBlock } from '@/payload-types'

import { approvedHeaders, buildRequestURL, extractPublicValue, readUpstream } from './connection'
import { resolveParameters, type RecordCollection, type Scalar } from './parameters'
import { readIntegrationToken } from './secrets'
import { relationshipID } from './validation'

const documentCollections = [
  'events',
  'event-cycles',
  'pages',
  'partners',
  'posts',
  'topics',
  'tags',
  'member-profiles',
] as const
type DocumentCollection = (typeof documentCollections)[number]

type Context = { collection: DocumentCollection; id: number }
export type Placement = {
  block: string
  target?: Context
  template?: string
  region?: 'content' | 'informationPanel'
  defaults?: boolean
}

export function asDocumentContext(
  collection: string | undefined,
  id: unknown,
): Context | undefined {
  const match = documentCollections.find((entry) => entry === collection)
  return match && typeof id === 'number' && Number.isSafeInteger(id) && id > 0
    ? { collection: match, id }
    : undefined
}

function sign(value: string) {
  const secret = process.env.PAYLOAD_SECRET
  if (!secret) throw new Error('Live-data signing key is unavailable')
  return createHmac('sha256', secret).update('wkf:live-data:').update(value).digest()
}

export function createBlockHandle(placement: Placement): string {
  const value = Buffer.from(JSON.stringify(placement)).toString('base64url')
  return value + '.' + sign(value).toString('base64url')
}

export function readBlockHandle(handle: string): Placement | undefined {
  if (!/^[\w-]{1,2048}\.[\w-]{43}$/.test(handle)) return
  const [value, signature] = handle.split('.')
  const supplied = Buffer.from(signature, 'base64url')
  if (supplied.length !== 32 || !timingSafeEqual(supplied, sign(value))) return
  return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as Placement
}

async function getPublishedLayout(payload: Payload, placement: Placement) {
  const { target } = placement
  const document =
    target &&
    (await payload.findByID({
      collection: target.collection,
      id: target.id,
      draft: false,
      depth: 0,
      context: publicRequestContext,
      overrideAccess: false,
      disableErrors: true,
    }))
  if (
    (target && !document) ||
    (document && '_status' in document && document._status !== 'published')
  )
    return
  if (placement.template && placement.region) {
    if (!isPageTemplateID(placement.template)) return
    const definition = getPageTemplateDefinition(placement.template)
    if (
      !definition?.rendererAvailable ||
      (definition.previewCollection ?? undefined) !== target?.collection
    )
      return
    const templates = await payload.find({
      collection: 'page-templates',
      depth: 0,
      draft: false,
      limit: 1,
      overrideAccess: true,
      where: {
        templateKey: { equals: placement.template },
        _status: { equals: 'published' },
        renderingMode: { equals: 'template' },
      },
    })
    return templates.docs[0]?.[placement.region]
  }
  if (document && placement.defaults && 'eventDefaults' in document)
    return document.eventDefaults?.layout
  if (document && 'layout' in document) return document.layout
  if (!target && !placement.template) {
    const home = await payload.findGlobal({
      slug: 'homepage-sections',
      depth: 0,
      draft: false,
      context: publicRequestContext,
      overrideAccess: false,
    })
    if (home._status === 'published') return home.layout
  }
}

export async function findActiveSource(payload: Payload, sourceReference: unknown) {
  const sourceID = relationshipID(sourceReference)
  if (!sourceID) return
  const source = await payload.findByID({
    collection: 'live-data-sources',
    id: sourceID,
    depth: 0,
    disableErrors: true,
    overrideAccess: true,
  })
  const integrationID = relationshipID(source?.integration)
  if (!source?.active || !integrationID) return
  const integration = await payload.findByID({
    collection: 'live-data-integrations',
    id: integrationID,
    depth: 0,
    disableErrors: true,
    overrideAccess: true,
  })
  if (!integration?.active) return
  return { source, integration }
}

export async function readPublishedIntegrationData(
  payload: Payload,
  collection: RecordCollection,
  id: number,
) {
  const record = await payload.findByID({
    collection,
    id,
    draft: false,
    depth: 0,
    overrideAccess: false,
    disableErrors: true,
    context: { ...publicRequestContext, liveDataRead: true },
    select: { integrationData: true, _status: true },
  })
  return record?._status === 'published' ? record.integrationData : undefined
}

const cache = new Map<string, { expiry: number; work: Promise<Scalar | undefined> }>()
const requests = new Map<string, { until: number; count: number }>()
const maximumCacheEntries = 500
let requestsInFlight = 0

export async function resolvePublishedBlock(
  payload: Payload,
  placement: Placement,
): Promise<Scalar | undefined> {
  const layout = await getPublishedLayout(payload, placement)
  const entry = Array.from(walkContentLeafBlocks(layout)).find(
    ({ block }) => block.blockType === 'liveData' && block.id === placement.block,
  )
  if (!entry) return
  const block = entry.block as unknown as LiveDataBlock
  const configuration = await findActiveSource(payload, block.source)
  if (!configuration) return
  const { source, integration } = configuration
  const parameters = source.parameters ?? []
  const values = await resolveParameters({
    bindings: block.bindings,
    integration: integration.key,
    parameters: integration.parameters ?? [],
    requestParameters: parameters,
    async readValue(collection, explicitID) {
      const recordID =
        explicitID ??
        (placement.target?.collection === collection ? placement.target.id : undefined)
      if (!recordID) return
      return readPublishedIntegrationData(payload, collection, recordID)
    },
  })
  if (!values) return
  const url = buildRequestURL(integration.origin, source.path, parameters, values)
  if (!url) return
  const headers: Record<string, string> = {
    accept: source.responseField ? 'application/json' : 'text/plain',
  }
  if (integration.authentication !== 'none') {
    const token = await readIntegrationToken(payload, integration)
    if (!token) return
    if (integration.authentication === 'bearer') headers.authorization = 'Bearer ' + token
    else if (integration.keyHeader && approvedHeaders().includes(integration.keyHeader)) {
      headers[integration.keyHeader] = token
    } else return
  }
  const key = createHash('sha256')
    .update(JSON.stringify([source.id, source.updatedAt, url.href, headers]))
    .digest('hex')
  const now = Date.now()
  const cached = cache.get(key)
  if (cached && cached.expiry > now) return cached.work
  cache.delete(key)
  const existing = requests.get(integration.origin)
  const budget = existing && existing.until > now ? existing : { until: now + 60_000, count: 0 }
  if (budget.count >= 60 || requestsInFlight >= 8) return
  budget.count += 1
  requests.set(integration.origin, budget)
  requestsInFlight++
  const work = readUpstream(url, headers)
    .then((body) => extractPublicValue(body, source.responseField))
    .catch(() => undefined)
    .then((value) => {
      if (value === undefined && cache.get(key)?.work === work) cache.delete(key)
      return value
    })
    .finally(() => {
      requestsInFlight--
    })
  while (cache.size >= maximumCacheEntries) {
    const oldest = cache.keys().next().value
    if (!oldest) break
    cache.delete(oldest)
  }
  cache.set(key, { expiry: now + 30_000, work })
  return work
}
