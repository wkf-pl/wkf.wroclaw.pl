import { expect, test } from '@playwright/test'
import { getPayload, type Payload } from 'payload'

import config from '@/payload.config'

import { createLocationFixture } from '../helpers/location-fixture'
import { createLexicalDocument } from '../helpers/lexical-document'
import { login } from '../helpers/login'
import { administratorTestUser, editorTestUser } from '../helpers/seedUser'

const origin = 'https://live-data-e2e.example.com'
let payload: Payload
let integrationID: number
let locationID: number
let eventID: number
let pageID: number

test.beforeAll(async () => {
  process.env.WKF_LIVE_DATA_ORIGINS = origin
  payload = await getPayload({ config })
  const users = await payload.find({
    collection: 'users',
    where: { email: { in: [administratorTestUser.email, editorTestUser.email] } },
  })
  const admin = users.docs.find(({ email }) => email === administratorTestUser.email)!
  const editor = users.docs.find(({ email }) => email === editorTestUser.email)!
  const integration = await payload.create({
    collection: 'live-data-integrations',
    user: admin,
    data: {
      key: 'wkf-live-data-e2e',
      name: 'Integracja E2E',
      origin,
      authentication: 'none',
      parameters: [
        {
          key: 'code',
          label: 'Kod zewnętrzny',
          type: 'text',
          origin: 'record',
          collection: 'events',
        },
      ],
    },
  })
  integrationID = integration.id
  const source = await payload.create({
    collection: 'live-data-sources',
    user: admin,
    data: {
      integration: integration.id,
      name: 'Dostępność E2E',
      path: '/check',
      parameters: [{ key: 'code', name: 'code', placement: 'query', required: true }],
    },
  })
  const location = await createLocationFixture(payload, {
    venueName: 'Miejsce testowe Dane na żywo',
  })
  locationID = location.id
  const event = await payload.create({
    collection: 'events',
    user: editor,
    draft: false,
    data: {
      _status: 'published',
      title: 'Wydarzenie testowe Dane na żywo',
      slug: 'dane-na-zywo-wydarzenie-e2e',
      author: editor.id,
      calendarRevision: 0,
      capacityMode: 'unlimited',
      eventType: 1,
      excerpt: createLexicalDocument('Live-data event'),
      layout: [{ blockType: 'richText', content: createLexicalDocument('Live-data content') }],
      startAt: '2026-12-01T10:00:00.000Z',
      endAt: '2026-12-01T12:00:00.000Z',
      location: location.id,
      participation: 'public',
      timeMode: 'timed',
    },
  })
  eventID = event.id
  const page = await payload.create({
    collection: 'pages',
    user: editor,
    data: {
      author: editor.id,
      _status: 'published',
      title: 'Dane na żywo E2E',
      slug: 'dane-na-zywo-e2e',
      layout: [
        {
          blockType: 'liveData',
          source: source.id,
          trigger: 'click',
          buttonLabel: 'Sprawdź dane',
          message: 'Wynik: {value}',
          bindings: [
            {
              key: 'code',
              mode: 'record',
              record: { relationTo: 'events', value: event.id },
            },
          ],
        },
      ],
    },
  })
  pageID = page.id
})

test.afterAll(async () => {
  if (pageID) await payload.delete({ collection: 'pages', id: pageID })
  if (eventID) await payload.delete({ collection: 'events', id: eventID })
  if (locationID) await payload.delete({ collection: 'locations', id: locationID })
  if (integrationID) {
    await payload.delete({
      collection: 'live-data-sources',
      where: { integration: { equals: integrationID } },
    })
    await payload.delete({ collection: 'live-data-integrations', id: integrationID })
  }
})

test('loads the editor parameter form and displays a result on demand', async ({ page }) => {
  test.setTimeout(90_000)
  await login({ page, user: editorTestUser })
  await page.goto('/admin/collections/events/' + eventID)
  const integrations = page.locator('#field-integrationRows')
  await expect(integrations).toHaveClass(/array-field/)
  await expect(integrations).toContainText('Integracje')
  expect(
    await integrations.evaluate(
      (section) =>
        (document.querySelector('#field-externalLinks')?.compareDocumentPosition(section) ?? 0) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ),
  ).toBeTruthy()
  await integrations.getByRole('button', { name: 'Dodaj integrację' }).click()
  await integrations.getByRole('combobox', { name: 'Integracja' }).click()
  await page.getByRole('option', { name: 'Integracja E2E' }).click()
  await page.getByLabel('Kod zewnętrzny').fill('00123')
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' && response.url().includes('/api/events/' + eventID),
  )
  await page.getByRole('button', { name: 'Zapisz szkic' }).click()
  const response = await saved
  expect(response.ok(), await response.text()).toBe(true)
  expect(
    (await payload.findByID({ collection: 'events', id: eventID, draft: true })).integrationData,
  ).toEqual({ 'wkf-live-data-e2e': { code: '00123' } })
  await page.reload()
  await expect(integrations.getByLabel('Kod zewnętrzny')).toHaveValue('00123')

  await page.goto('/admin/collections/pages/' + pageID)
  const source = page.locator('.row__fields').filter({ hasText: 'Źródło danych' })
  await expect(source.getByRole('combobox', { name: 'Źródło danych' })).toBeVisible()
  await expect(source).toContainText('Dostępność E2E')
  await expect(source).toContainText('Moment pobrania')
  const buttonLabel = source.getByRole('textbox', { name: 'Napis na przycisku' })
  await expect(buttonLabel).toHaveValue('Sprawdź dane')
  const trigger = source.getByRole('combobox').nth(1)
  await trigger.click()
  await page.getByRole('option', { name: 'Po otwarciu strony' }).click()
  await expect(buttonLabel).toBeHidden()
  await trigger.click()
  await page.getByRole('option', { name: 'Po kliknięciu' }).click()
  await expect(buttonLabel).toHaveValue('Sprawdź dane')
  await expect(page.locator('.blocks-field__block-header')).toContainText('Dostępność E2E')
  const binding = page.getByRole('group', { name: 'Kod zewnętrzny' })
  const recordRow = binding.locator('.row__fields')
  await expect(recordRow.getByRole('combobox', { name: 'Sposób ustawiania' })).toBeVisible()
  await expect(binding).toContainText('Wybierz dokument')
  const recordInput = recordRow.getByRole('combobox', { name: 'Rekord' })
  const recordField = recordRow.locator(':scope > .field-type').filter({
    has: page.getByRole('combobox', { name: 'Rekord' }),
  })
  const clearRecord = recordField.locator('.clear-indicator')
  await expect(clearRecord).toBeVisible()
  await clearRecord.click()
  await recordInput.click()
  await recordInput.fill('testowe Dane na żywo')
  await page.getByRole('option', { name: 'Wydarzenie testowe Dane na żywo' }).click()
  await expect(recordField).toContainText('Wydarzenie testowe Dane na żywo')

  await page.getByRole('button', { name: 'Dodaj blok treści', exact: true }).click()
  await page.locator('.block-search__input').fill('Dane na żywo')
  await expect(page.getByAltText('Panel z wykresem i przyciskiem')).toBeVisible()

  let requests = 0
  await page.route('**/api/live-data?block=*', async (route) => {
    requests += 1
    await route.fulfill({ json: { value: '<b>12</b>' } })
  })
  await page.goto('/dane-na-zywo-e2e')
  expect(requests).toBe(0)
  await page.getByRole('button', { name: 'Sprawdź dane' }).click()
  await expect(page.getByRole('status')).toContainText('Wynik: <b>12</b>')
  expect(requests).toBe(1)
})
