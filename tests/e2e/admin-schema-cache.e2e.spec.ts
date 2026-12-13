import { expect, test, type Page } from '@playwright/test'
import { getPayload } from 'payload'
import config from '@/payload.config'
import { login } from '../helpers/login'
import { editorTestUser, readOnlyTestUser } from '../helpers/seedUser'

type Transfer = { key: string; includesSchema: boolean }
declare global {
  interface Window {
    schemaTransfers: Transfer[]
    cachedColumnReferences: number
  }
}

// Inspect the actual Flight packets without retaining document data or cookies.
async function observeTransfers(page: Page) {
  await page.addInitScript(() => {
    window.schemaTransfers = []
    window.cachedColumnReferences = 0
    const fetch = window.fetch.bind(window)
    window.fetch = async (...args) => {
      const response = await fetch(...args)
      if (response.headers.get('content-type')?.includes('text/x-component')) {
        void response
          .clone()
          .text()
          .then((text) => {
            function visit(value: unknown) {
              if (!value || typeof value !== 'object') return
              if ('cachedBlocksIndex' in value && typeof value.cachedBlocksIndex === 'number') {
                window.cachedColumnReferences++
              }
              if (
                'packet' in value &&
                value.packet &&
                typeof value.packet === 'object' &&
                'key' in value.packet &&
                typeof value.packet.key === 'string' &&
                'schema' in value.packet
              ) {
                window.schemaTransfers.push({
                  key: value.packet.key,
                  includesSchema: value.packet.schema !== null,
                })
              }
              for (const child of Object.values(value)) visit(child)
            }
            for (const line of text.split('\n')) {
              const match = line.match(/^[\da-f]+:([\[{].*)$/u)
              if (!match) continue
              try {
                visit(JSON.parse(match[1]))
              } catch {
                /* Non-JSON Flight stream record. */
              }
            }
          })
          .catch(() => undefined)
      }
      return response
    }
  })
}

async function list(page: Page, slug: string) {
  await page.locator('#nav-' + slug).evaluate((link: HTMLElement) => link.click())
  await expect(page.locator('.collection-list--' + slug)).toBeVisible()
}

async function replaceSession(page: Page, user: { email: string; password: string }) {
  await page.evaluate(
    async (user) => {
      const logout = await fetch('/api/users/logout', { method: 'POST' })
      if (!logout.ok) throw Error('Logout failed')
      const login = await fetch('/api/users/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(user),
      })
      if (!login.ok) throw Error('Login failed')
    },
    { email: user.email, password: user.password },
  )
}

async function transfers(page: Page, key: string) {
  return page.evaluate(
    (key) =>
      window.schemaTransfers
        .filter((entry) => entry.key === key)
        .map((entry) => entry.includesSchema),
    key,
  )
}

test('reuses a collection across views and keeps another tab independent', async ({
  page,
  context,
}) => {
  await observeTransfers(page)
  await login({ page, user: editorTestUser })
  await list(page, 'pages')
  await list(page, 'events')
  await list(page, 'pages')
  await expect.poll(() => transfers(page, 'c.pages')).toEqual([true, false])

  const other = await context.newPage()
  await observeTransfers(other)
  await other.goto('/admin')
  await expect(other.locator('.dashboard')).toBeVisible()
  await list(page, 'events')
  await list(other, 'pages')
  await expect.poll(() => transfers(other, 'c.pages')).toEqual([true])
  await list(page, 'pages')
  await expect.poll(() => transfers(page, 'c.pages')).toEqual([true, false, false])
  await expect(other.locator('.collection-list--pages table')).toBeVisible()
})

test('restores an inactive blocks column from the cached collection', async ({ page }) => {
  await observeTransfers(page)
  await login({ page, user: editorTestUser })
  await list(page, 'pages')
  await list(page, 'events')
  await list(page, 'pages')
  await expect.poll(() => transfers(page, 'c.pages')).toEqual([true, false])
  await expect.poll(() => page.evaluate(() => window.cachedColumnReferences)).toBeGreaterThan(0)
  await page.locator('#toggle-list-columns').click()
  const layout = page.locator('#layout.pill-selector__pill')
  await expect(layout).toHaveAttribute('aria-checked', 'false')
  await layout.click()
  await expect(page.locator('#heading-layout')).toBeVisible()
  await layout.click()
  await expect(page.locator('#heading-layout')).toHaveCount(0)
})

test('reopens a relationship drawer with its cached schema', async ({ page }) => {
  await observeTransfers(page)
  await login({ page, user: editorTestUser })
  await page.goto('/admin/collections/tags/create')
  const add = page.locator('#group-add-new button').first()
  for (const includesSchema of [true, false]) {
    await add.click()
    const drawer = page.locator('.doc-drawer.drawer--is-open')
    await expect(drawer.locator('#field-slug')).toBeEditable()
    await expect
      .poll(() => transfers(page, 'c.tag-groups'))
      .toEqual(includesSchema ? [true] : [true, false])
    await drawer.locator('.doc-drawer__header-close').click()
    await expect(drawer).toBeHidden()
  }
})

test('replaces cached schemas and root permissions after a live role edit and an account switch', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const payload = await getPayload({ config })
  const fixture = 'cache-' + Date.now()
  const role = await payload.create({
    collection: 'roles',
    data: {
      name: fixture,
      key: fixture,
      permissions: [
        { resource: 'posts', readAllowed: true },
        { resource: 'tags', readAllowed: true, canCreate: true },
      ],
    },
  })
  const user = {
    displayName: fixture,
    email: fixture + '@example.invalid',
    password: editorTestUser.password,
  }
  let peerID: number | undefined
  let userID: number | undefined
  try {
    userID = (await payload.create({ collection: 'users', data: { ...user, roles: [role.id] } })).id
    await login({ page, user })
    await list(page, 'tags')
    const create = page.locator('a[href="/admin/collections/tags/create"]')
    await expect(create.first()).toBeVisible()
    const initialDocument = await page.evaluate(() => performance.timeOrigin)
    await payload.update({
      collection: 'roles',
      id: role.id,
      data: {
        permissions: [
          { resource: 'posts', readAllowed: true },
          { resource: 'tags', readAllowed: true },
        ],
      },
    })
    await list(page, 'posts')
    await expect.poll(() => page.evaluate(() => performance.timeOrigin)).not.toBe(initialDocument)
    await list(page, 'tags')
    await expect(create).toHaveCount(0)
    const restrictedDocument = await page.evaluate(() => performance.timeOrigin)
    expect(
      await page.evaluate(
        async (name) =>
          (
            await fetch('/api/tags', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name }),
            })
          ).status,
        fixture,
      ),
    ).toBe(403)

    // Payload still reports collection read access when it is narrowed to owned records.
    await payload.update({
      collection: 'roles',
      id: role.id,
      data: {
        permissions: [
          { resource: 'posts', readAllowed: true, readOwn: true },
          { resource: 'tags', readAllowed: true },
        ],
      },
    })
    await list(page, 'posts')
    await expect
      .poll(() => page.evaluate(() => performance.timeOrigin))
      .not.toBe(restrictedDocument)
    await list(page, 'tags')
    await payload.update({
      collection: 'roles',
      id: role.id,
      data: {
        permissions: [
          { resource: 'posts', readAllowed: true },
          { resource: 'tags', readAllowed: true, canCreate: true },
        ],
      },
    })
    await list(page, 'posts')
    await list(page, 'tags')
    await expect(create.first()).toBeVisible()
    const restoredDocument = await page.evaluate(() => performance.timeOrigin)

    // Switch the HTTP session without first discarding the tab's in-memory cache.
    const peer = {
      ...user,
      email: fixture + '-peer@example.invalid',
      displayName: fixture + '-peer',
    }
    peerID = (await payload.create({ collection: 'users', data: { ...peer, roles: [role.id] } })).id
    await replaceSession(page, peer)
    await list(page, 'posts')
    await expect(page.locator('.wkf-user-menu__label')).toHaveText(peer.displayName)
    await expect.poll(() => page.evaluate(() => performance.timeOrigin)).not.toBe(restoredDocument)
    const peerDocument = await page.evaluate(() => performance.timeOrigin)
    await list(page, 'tags')
    await replaceSession(page, readOnlyTestUser)
    await list(page, 'posts')
    await expect(page.locator('.wkf-user-menu__label')).toHaveText(readOnlyTestUser.displayName)
    await expect.poll(() => page.evaluate(() => performance.timeOrigin)).not.toBe(peerDocument)
    await expect(page.locator('#nav-tags')).toHaveCount(0)
    await expect(page.locator('a[href="/admin/collections/posts/create"]')).toHaveCount(0)
  } finally {
    await payload.delete({ collection: 'tags', where: { name: { equals: fixture } } })
    if (peerID !== undefined) await payload.delete({ collection: 'users', id: peerID })
    if (userID !== undefined) await payload.delete({ collection: 'users', id: userID })
    await payload.delete({ collection: 'roles', id: role.id })
  }
})
