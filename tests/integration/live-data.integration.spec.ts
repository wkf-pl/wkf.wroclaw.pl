import { sql } from '@payloadcms/db-postgres'
import { createLocalReq, getPayload, initTransaction, killTransaction } from 'payload'
import { afterEach, expect, it, vi } from 'vitest'

import { publicRequestContext } from '@/modules/content/public-access'
import { readUpstream } from '@/modules/live-data/connection'
import { createBlockHandle, resolvePublishedBlock } from '@/modules/live-data/public-block'
import { tokenEndpoints } from '@/modules/live-data/secrets'
import config from '@/payload.config'
import type { PageTemplate } from '@/payload-types'
import { GET as getLiveData } from '@/app/api/live-data/route'

import { up, down } from '../../migrations/20261201_211324_live_data'
import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'
import { createContentTaxonomyFixture } from '../helpers/content-taxonomy-fixture'
import { createLexicalDocument } from '../helpers/lexical-document'
import { createLocationFixture } from '../helpers/location-fixture'

vi.mock('@/modules/live-data/connection', { spy: true })

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllEnvs()
})

it('applies the migration to existing JSONB layouts without changing them', async () => {
  const payload = await getPayload({ config })
  const req = await createLocalReq({}, payload)
  await initTransaction(req)
  try {
    const transactionID = await req.transactionID
    const db =
      transactionID == null
        ? undefined
        : (payload.db.sessions?.[transactionID]?.db as MigrateUpArgs['db'])
    if (!db) throw new Error('Missing test transaction')
    await down({ db, payload, req } as MigrateDownArgs)
    await db.execute(sql`
      INSERT INTO pages(title, layout) VALUES ('Existing live-data migration fixture', '[{"blockType":"heading","heading":"Existing"}]'::jsonb);
      INSERT INTO _pages_v (parent_id, version_layout, version__status, latest)
        SELECT id, layout, 'published', true FROM pages WHERE title = 'Existing live-data migration fixture';
    `)
    await up({ db, payload, req } as MigrateUpArgs)
    const result = await db.execute(sql`
      SELECT page.layout, version.version_layout FROM pages page JOIN _pages_v version ON version.parent_id = page.id
      WHERE page.title = 'Existing live-data migration fixture';
    `)
    expect(result.rows).toEqual([
      {
        layout: [{ blockType: 'heading', heading: 'Existing' }],
        version_layout: [{ blockType: 'heading', heading: 'Existing' }],
      },
    ])
  } finally {
    await killTransaction(req)
  }
})

it('publishes live blocks from event and location records, versioned data, and protected tokens', async () => {
  const fixture = await createContentTaxonomyFixture('live-data')
  const { payload, author } = fixture
  const integrationKey = 'test-live-data'
  const origin = 'https://live-data.example.com'
  vi.stubEnv('WKF_LIVE_DATA_ORIGINS', origin)
  vi.stubEnv('WKF_LIVE_DATA_ENCRYPTION_KEY', Buffer.alloc(32, 111).toString('base64'))
  const adminRole = (
    await payload.find({ collection: 'roles', where: { key: { equals: 'administrator' } } })
  ).docs[0]
  const admin = await payload.create({
    collection: 'users',
    data: {
      displayName: 'Live-data test administrator',
      email: 'live-data-admin@example.invalid',
      password: 'integration-test-secret',
      roles: [adminRole.id],
    },
  })
  let integrationID: number | undefined
  let eventID: number | undefined
  let locationID: number | undefined
  let pageID: number | undefined
  let originalTemplate: PageTemplate | undefined
  let eventVenueID: number | undefined
  try {
    const integrationData = {
      key: integrationKey,
      name: 'Test provider',
      origin,
      authentication: 'bearer' as const,
      parameters: [
        {
          key: 'eventId',
          label: 'External event',
          type: 'text' as const,
          origin: 'override' as const,
          collection: 'events' as const,
        },
        {
          key: 'place',
          label: 'External place',
          type: 'text' as const,
          origin: 'record' as const,
          collection: 'locations' as const,
        },
        {
          key: 'date',
          label: 'Date',
          type: 'date' as const,
          origin: 'block' as const,
          defaultValue: '2026-12-01',
        },
      ],
    }
    await expect(
      payload.create({
        collection: 'live-data-integrations',
        data: integrationData,
        user: author,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
    const integration = await payload.create({
      collection: 'live-data-integrations',
      data: integrationData,
      user: admin,
      overrideAccess: false,
    })
    integrationID = integration.id

    const endpoint = tokenEndpoints.find(({ method }) => method === 'post')!
    async function setToken(user: typeof admin, token: string | null) {
      const requestOrigin = new URL(payload.config.serverURL).origin
      const req = await createLocalReq(
        {
          req: {
            headers: new Headers({ origin: requestOrigin, 'content-type': 'application/json' }),
            routeParams: { id: String(integration.id) },
            json: async () => ({ token }),
          },
          user,
        },
        payload,
      )
      return endpoint.handler(req)
    }
    expect((await setToken(author, 'editor-token')).status).toBe(403)
    expect(await (await setToken(admin, 'first-token')).json()).toEqual({ configured: true })
    expect(await (await setToken(admin, 'updated-token')).json()).toEqual({ configured: true })
    await expect(
      payload.find({ collection: 'integration-secrets', user: admin, overrideAccess: false }),
    ).rejects.toThrow()

    const eventSource = await payload.create({
      collection: 'live-data-sources',
      user: admin,
      overrideAccess: false,
      data: {
        integration: integration.id,
        name: 'Places',
        path: '/events/{event}/places',
        responseField: 'data.remaining',
        parameters: [{ key: 'eventId', name: 'event', placement: 'path', required: true }],
      },
    })
    const placeSource = await payload.create({
      collection: 'live-data-sources',
      user: admin,
      overrideAccess: false,
      data: {
        integration: integration.id,
        name: 'Opening hours',
        path: '/hours',
        responseField: 'open',
        parameters: [
          { key: 'place', name: 'place', placement: 'query', required: true },
          { key: 'date', name: 'date', placement: 'query', required: true },
        ],
      },
    })
    const location = await createLocationFixture(payload, {
      venueName: 'Live-data location',
      integrationData: { [integrationKey]: { place: 'central' } },
    })
    locationID = location.id
    const placeDraft = await payload.update({
      collection: 'locations',
      id: location.id,
      user: author,
      overrideAccess: false,
      draft: true,
      data: { deletedAt: null, integrationData: { [integrationKey]: { place: 'draft-place' } } },
    })
    expect(placeDraft.integrationData).toEqual({ [integrationKey]: { place: 'draft-place' } })

    const eventVenue = await createLocationFixture(payload, { venueName: 'Live-data event venue' })
    eventVenueID = eventVenue.id
    const event = await payload.create({
      collection: 'events',
      user: author,
      overrideAccess: false,
      draft: false,
      data: {
        _status: 'published',
        author: author.id,
        calendarRevision: 0,
        capacityMode: 'unlimited',
        eventType: 1,
        excerpt: createLexicalDocument('Live-data event'),
        startAt: '2026-12-01T10:00:00.000Z',
        endAt: '2026-12-01T12:00:00.000Z',
        location: eventVenue.id,
        participation: 'public',
        timeMode: 'timed',
        slug: 'test-live-data-event',
        title: 'Live-data event',
        integrationData: { [integrationKey]: { eventId: '000123' } },
        layout: [
          {
            blockType: 'liveData',
            source: eventSource.id,
            trigger: 'click',
            bindings: [{ key: 'eventId', mode: 'current' }],
          },
        ],
      },
    })
    eventID = event.id
    const eventPlacement = {
      block: event.layout[0].id!,
      target: { collection: 'events' as const, id: event.id },
    }
    const originalVersion = (
      await payload.findVersions({ collection: 'events', where: { parent: { equals: event.id } } })
    ).docs[0]
    await payload.update({
      collection: 'events',
      id: event.id,
      draft: true,
      user: author,
      overrideAccess: false,
      data: { integrationData: { [integrationKey]: { eventId: '000777' } } },
    })
    expect(
      (
        await payload.findByID({
          collection: 'events',
          id: event.id,
          draft: false,
          context: publicRequestContext,
          overrideAccess: false,
        })
      ).integrationData,
    ).toBeUndefined()
    const page = await payload.create({
      collection: 'pages',
      user: author,
      overrideAccess: false,
      data: {
        _status: 'published',
        author: author.id,
        slug: 'live-data-locations',
        title: 'Live-data locations',
        layout: [
          {
            blockType: 'sectionGroup',
            sections: [
              {
                blocks: [
                  {
                    blockType: 'liveData',
                    trigger: 'auto',
                    source: placeSource.id,
                    bindings: [
                      {
                        key: 'place',
                        mode: 'record',
                        record: { relationTo: 'locations', value: location.id },
                      },
                      { key: 'date', mode: 'literal', value: '2026-12-02' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    })
    pageID = page.id
    const group = page.layout[0]
    if (group.blockType !== 'sectionGroup') throw new Error('Expected nested block')
    const pagePlacement = {
      block: group.sections[0].blocks![0].id!,
      target: { collection: 'pages' as const, id: page.id },
    }
    vi.mocked(readUpstream).mockImplementation(async (url, headers) => {
      expect(headers.authorization).toBe('Bearer updated-token')
      if (url.pathname === '/events/000123/places') return '{"data":{"remaining":12},"private":42}'
      if (url.pathname === '/events/000456/places') return '{"data":{"remaining":0}}'
      expect(url.href).toBe(origin + '/hours?place=central&date=2026-12-02')
      return '{"open":false}'
    })
    expect(await resolvePublishedBlock(payload, eventPlacement)).toBe(12)
    originalTemplate = (
      await payload.find({
        collection: 'page-templates',
        where: { templateKey: { equals: 'event-detail' } },
      })
    ).docs[0]
    const template = await payload.update({
      collection: 'page-templates',
      id: originalTemplate.id,
      draft: false,
      data: {
        _status: 'published',
        renderingMode: 'template',
        hero: [{ blockType: 'currentItemField', field: 'title', variant: 'primaryHeading' }],
        informationPanel: [
          {
            blockType: 'liveData',
            trigger: 'click',
            source: eventSource.id,
            bindings: [{ key: 'eventId', mode: 'current' }],
          },
        ],
      },
    })
    const templateBlock = template.informationPanel?.[0]
    if (!templateBlock?.id) throw new Error('Missing live-data block in event template')
    const templatePlacement = {
      block: templateBlock.id,
      target: eventPlacement.target,
      template: 'event-detail',
      region: 'informationPanel' as const,
    }
    expect(await resolvePublishedBlock(payload, templatePlacement)).toBe(12)
    const handle = createBlockHandle(templatePlacement)
    const response = await getLiveData(
      new Request('https://wkf.example.com/api/live-data?block=' + handle + '&eventId=untrusted'),
    )
    expect(await response.json()).toEqual({ value: 12 })
    expect(
      (await getLiveData(new Request('https://wkf.example.com/api/live-data?block=x' + handle)))
        .status,
    ).toBe(404)

    expect(await resolvePublishedBlock(payload, pagePlacement)).toBe(false)
    expect(await resolvePublishedBlock(payload, pagePlacement)).toBe(false)
    expect(readUpstream).toHaveBeenCalledTimes(2)
    await payload.update({
      collection: 'events',
      id: event.id,
      user: author,
      overrideAccess: false,
      draft: false,
      data: {
        _status: 'published',
        layout: [
          {
            id: eventPlacement.block,
            blockType: 'liveData',
            trigger: 'click',
            source: eventSource.id,
            bindings: [{ key: 'eventId', mode: 'current', value: '000456' }],
          },
        ],
      },
    })
    expect(await resolvePublishedBlock(payload, eventPlacement)).toBe(0)
    await payload.restoreVersion({ collection: 'events', id: originalVersion.id })
    expect(await resolvePublishedBlock(payload, eventPlacement)).toBe(12)
    await payload.delete({ collection: 'locations', id: location.id })
    locationID = undefined
    expect(await resolvePublishedBlock(payload, pagePlacement)).toBeUndefined()
    await payload.update({
      collection: 'live-data-sources',
      id: eventSource.id,
      data: { active: false },
      user: admin,
      overrideAccess: false,
    })
    expect(await resolvePublishedBlock(payload, eventPlacement)).toBeUndefined()
  } finally {
    if (originalTemplate)
      await payload.update({
        collection: 'page-templates',
        id: originalTemplate.id,
        draft: false,
        data: {
          _status: originalTemplate._status,
          renderingMode: originalTemplate.renderingMode,
          hero: originalTemplate.hero,
          informationPanel: originalTemplate.informationPanel,
          content: originalTemplate.content,
        },
      })
    if (pageID) await payload.delete({ collection: 'pages', id: pageID })
    if (eventID) await payload.delete({ collection: 'events', id: eventID })
    if (locationID) await payload.delete({ collection: 'locations', id: locationID })
    if (eventVenueID) await payload.delete({ collection: 'locations', id: eventVenueID })
    if (integrationID) {
      await payload.delete({
        collection: 'integration-secrets',
        where: { integration: { equals: integrationID } },
      })
      await payload.delete({
        collection: 'live-data-sources',
        where: { integration: { equals: integrationID } },
      })
      await payload.delete({ collection: 'live-data-integrations', id: integrationID })
    }
    await payload.delete({ collection: 'users', id: admin.id })
    await fixture.cleanup()
  }
}, 30_000)
