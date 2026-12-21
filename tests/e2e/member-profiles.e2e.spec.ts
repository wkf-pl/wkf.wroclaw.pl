import { randomUUID } from 'node:crypto'

import sharp from 'sharp'
import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'

import { createRichTextDocument } from '../../src/modules/members/rich-text.js'
import type { MemberProfile, Page, Role, User } from '../../src/payload-types.js'
import config from '../../src/payload.config.js'
import { login } from '../helpers/login'
import { getRpgSystemTagGroup } from '../helpers/rpg-system-fixture'
import { administratorTestUser } from '../helpers/seedUser'

const profileOwnerUser = {
  displayName: 'Codex Member Profile Owner E2E',
  email: 'codex-member-profile-owner-e2e@example.invalid',
  password: 'Dk2p-H3xQ-6FZc-Y8jV',
}
const photoOwnerUser = {
  displayName: 'Codex Member Profile Photo E2E',
  email: 'codex-member-profile-photo-e2e@example.invalid',
  password: 'Dk2p-H3xQ-6FZc-Y8jV',
}
const profileCreatorUser = {
  displayName: 'Codex Member Profile Creator E2E',
  email: 'codex-member-profile-creator-e2e@example.invalid',
  password: 'Dk2p-H3xQ-6FZc-Y8jV',
}
const ordinaryUser = {
  displayName: 'Codex Ordinary User E2E',
  email: 'codex-ordinary-user-e2e@example.invalid',
  password: 'Dk2p-H3xQ-6FZc-Y8jV',
}
const testEmails = [
  profileOwnerUser.email,
  photoOwnerUser.email,
  profileCreatorUser.email,
  ordinaryUser.email,
]
const rpgTagSlugs = ['member-profile-e2e-alien', 'member-profile-e2e-mothership']
const outsideTagSlug = 'member-profile-e2e-not-a-system'

let owner: User
let ownerProfile: MemberProfile
let embeddedPage: Page
const ownerPublicName = `Alicja Bez Zdjęcia ${randomUUID().slice(0, 8)}`

async function findRole(key: string): Promise<Role> {
  const payload = await getPayload({ config })
  const result = await payload.find({
    collection: 'roles',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    pagination: false,
    where: { key: { equals: key } },
  })
  if (!result.docs[0]) throw new Error(`The ${key} role must exist before running E2E tests.`)
  return result.docs[0]
}

async function createUser(user: typeof profileOwnerUser, role: Role): Promise<User> {
  const payload = await getPayload({ config })
  return payload.create({
    collection: 'users',
    data: { ...user, roles: [role.id] },
    depth: 1,
    overrideAccess: true,
  })
}

async function cleanupMemberProfileFixtures(): Promise<void> {
  const payload = await getPayload({ config })
  await payload.delete({
    collection: 'pages',
    overrideAccess: true,
    where: { slug: { equals: 'integration-member-profiles-e2e' } },
  })
  await payload.delete({
    collection: 'users',
    overrideAccess: true,
    where: { email: { in: testEmails } },
  })
  await payload.delete({
    collection: 'tags',
    where: { slug: { in: [...rpgTagSlugs, outsideTagSlug] } },
  })
}

test.beforeAll(async () => {
  const payload = await getPayload({ config })
  await cleanupMemberProfileFixtures()
  const [memberRole, userRole] = await Promise.all([findRole('member'), findRole('user')])
  const photoOwner = await createUser(photoOwnerUser, memberRole)
  ;[owner] = await Promise.all([
    createUser(profileOwnerUser, memberRole),
    createUser(profileCreatorUser, memberRole),
    createUser(ordinaryUser, userRole),
  ])

  ownerProfile = await payload.create({
    collection: 'member-profiles',
    data: {
      _status: 'published',
      about: createRichTextDocument([
        'Organizuję spotkania dla nowych osób i pomagam im znaleźć odpowiednie aktywności klubowe.',
      ]),
      clubFunction: 'Opiekunka nowych klubowiczów',
      contactChannels: [
        { type: 'email', url: 'member-profile-e2e@example.invalid' },
        { type: 'website', url: 'https://example.com/member-profile-e2e' },
      ],
      owner: owner.id,
      publicName: ownerPublicName,
      slug: 'generated-by-hook',
    },
    draft: false,
    overrideAccess: false,
    user: owner,
  })

  const avif = await sharp({
    create: { background: '#284e66', channels: 4, height: 640, width: 640 },
  })
    .avif()
    .toBuffer()
  const group = await getRpgSystemTagGroup(payload)
  const alien = await payload.create({
    collection: 'tags',
    data: { group: group.id, name: 'Alien RPG', slug: rpgTagSlugs[0] },
  })
  await payload.create({
    collection: 'tags',
    data: { group: group.id, name: 'Mothership', slug: rpgTagSlugs[1] },
  })
  await payload.create({
    collection: 'tags',
    data: { name: 'Tag spoza systemów RPG', slug: outsideTagSlug },
  })
  await payload.create({
    collection: 'member-profiles',
    data: {
      _status: 'published',
      about: createRichTextDocument([
        'Prowadzę sesje gier fabularnych i wspieram klubowe wydarzenia poświęcone fantastyce naukowej.',
      ]),
      runSystems: [alien.id],
      owner: photoOwner.id,
      photoChange: { data: avif.toString('base64') },
      publicName: 'Borys AVIF',
      slug: 'generated-by-hook',
    },
    draft: false,
    overrideAccess: false,
    user: photoOwner,
  })
  embeddedPage = await payload.create({
    collection: 'pages',
    data: {
      _status: 'published',
      author: owner.id,
      layout: [
        {
          blockType: 'heading',
          heading: 'Władze testowe',
          headingLevel: 'h2',
        },
        {
          blockType: 'listing',
          hideWhenEmpty: true,
          items: [
            {
              contextLabel: 'Prezes Zarządu',
              item: { relationTo: 'member-profiles', value: ownerProfile.id },
            },
          ],
          pageSize: 100,
          pagination: false,
          selectionMode: 'manual',
          sort: 'titleAscending',
          view: 'grid',
        },
      ],
      slug: 'integration-member-profiles-e2e',
      title: 'Integration member profiles E2E',
    },
    overrideAccess: true,
  })
})

test.afterAll(async () => {
  await cleanupMemberProfileFixtures()
})

test('renders the saved photo and the empty state in the admin profile list', async ({ page }) => {
  await login({ page, user: administratorTestUser })
  await page.goto('/admin/collections/member-profiles')

  const rowWithPhoto = page.getByRole('row').filter({ hasText: 'Borys AVIF' })
  const image = rowWithPhoto.getByRole('img', { name: 'Zdjęcie wizytówki' })
  await expect(image).toHaveAttribute('src', /\/photo\/.*-card\.webp$/)
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBeGreaterThan(0)

  const rowWithoutPhoto = page.getByRole('row').filter({ hasText: ownerPublicName })
  await expect(rowWithoutPhoto.getByText('<brak>', { exact: true })).toBeVisible()
})

test('renders the catalogue, rich profile, default avatar, AVIF derivative, and contacts', async ({
  page,
}) => {
  await page.goto('/members')

  const cards = page.locator('.memberCard')
  const aliceCard = cards.filter({ hasText: ownerPublicName })
  const borysCard = cards.filter({ hasText: 'Borys AVIF' })
  await expect(aliceCard).toHaveCount(1)
  await expect(borysCard).toHaveCount(1)
  await expect(aliceCard).toContainText('Opiekunka nowych klubowiczów')
  await expect(aliceCard.locator('img')).toHaveAttribute(
    'src',
    '/assets/member-profile-placeholder.webp',
  )
  await expect(borysCard.locator('img')).toHaveAttribute('src', /\/photo\/.*-card\.webp$/)

  await page.goto(`/members/${ownerProfile.slug}`)
  await expect(page.getByRole('heading', { level: 1, name: ownerPublicName })).toBeVisible()
  await expect(page.getByText('Organizuję spotkania dla nowych osób')).toBeVisible()
  await expect(page.getByTitle('E-mail')).toHaveAttribute(
    'href',
    'mailto:member-profile-e2e@example.invalid',
  )
  await expect(page.getByTitle('Strona WWW')).toHaveAttribute(
    'href',
    'https://example.com/member-profile-e2e',
  )
})

test('renders an embedded profile with its contextual label instead of the club function', async ({
  page,
}) => {
  await page.goto(`/${embeddedPage.slug}`)

  await expect(page.getByRole('heading', { level: 2, name: 'Władze testowe' })).toBeVisible()
  await expect(page.getByText('Prezes Zarządu')).toBeVisible()
  await expect(page.getByText('Opiekunka nowych klubowiczów')).toHaveCount(0)
  const profileLink = page.locator('.contentCard h2').getByRole('link', {
    exact: true,
    name: ownerPublicName,
  })
  await expect(profileLink).toBeVisible()
  await expect(profileLink).toHaveAttribute('href', `/members/${ownerProfile.slug}`)
  await expect(page.locator('.contentList-grid')).toBeVisible()
  await expect(page.locator('.contentCard img')).toHaveAttribute(
    'src',
    '/assets/member-profile-placeholder.webp',
  )
})

test(
  'invalidates the cached public profile after a Payload update',
  { tag: '@public-cache' },
  async ({ browser, page }) => {
    const profilePath = `/members/${ownerProfile.slug}`
    const originalHeading = page.getByRole('heading', { level: 1, name: ownerPublicName })
    await page.goto(profilePath)
    await expect(originalHeading).toBeVisible()

    const payload = await getPayload({ config })
    await payload.update({
      collection: 'member-profiles',
      context: { skipPublicCacheInvalidation: true },
      data: { _status: 'published', publicName: 'Alicja Bez Unieważnienia Cache' },
      draft: false,
      id: ownerProfile.id,
      overrideAccess: true,
    })

    await page.reload()
    await expect(originalHeading).toBeVisible()

    const administratorPage = await browser.newPage({ baseURL: test.info().project.use.baseURL })
    try {
      const updatedName = 'Alicja Po Aktualizacji Cache'
      await login({ page: administratorPage, user: administratorTestUser })
      const updateResponse = await updatePublicProfileName(
        administratorPage,
        ownerProfile.id,
        updatedName,
      )
      expect(updateResponse.ok, updateResponse.body).toBe(true)

      await page.reload()
      await expect(page.getByRole('heading', { level: 1, name: updatedName })).toBeVisible()
    } finally {
      await administratorPage.close()
    }
  },
)

async function updatePublicProfileName(
  page: import('@playwright/test').Page,
  profileID: number,
  publicName: string,
): Promise<{ body: string; ok: boolean }> {
  return page.evaluate(
    async ({ profileID, publicName }) => {
      const response = await fetch(`/api/member-profiles/${profileID}?draft=false`, {
        body: JSON.stringify({ _status: 'published', publicName }),
        headers: { 'content-type': 'application/json' },
        method: 'PATCH',
      })
      return { body: await response.text(), ok: response.ok }
    },
    { profileID, publicName },
  )
}

test('opens a member profile from account and publishes the automatically created draft', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await login({ page, user: profileCreatorUser })
  await page.goto('/admin/account')

  const navigation = page.locator('aside nav')
  await expect(navigation.getByText('Konto', { exact: true })).toHaveCount(0)
  await expect(navigation.getByText('Wizytówka', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Wizytówka publiczna' })).toBeVisible()
  await page.locator('.wkf-user-menu__trigger').click()
  const menuItems = page.locator('.wkf-user-menu__popup').locator('a, button')
  await expect(menuItems).toHaveText(['Konto', 'Wizytówka', 'Wyloguj'])

  await page.locator('.wkf-user-menu__popup').getByText('Wizytówka', { exact: true }).click()
  await expect(page).toHaveURL('/admin/profile', { timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'Podstawowe informacje' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Działalność klubowa' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Kontakt' })).toBeVisible()
  await expect(page.locator('#field-publicName')).toHaveValue(profileCreatorUser.displayName)
  await expect(page.getByRole('textbox', { name: 'Funkcje' })).toBeVisible()
  await expect(page.getByText('Aktywności klubowe', { exact: true })).toHaveCount(0)

  const playedSystems = page.locator('#field-playedSystems').getByRole('combobox')
  await playedSystems.click()
  await expect(page.getByRole('option', { name: /Alien RPG/ })).toBeVisible()
  await expect(page.getByRole('option', { name: /Tag spoza systemów RPG/ })).toHaveCount(0)
  await page.getByRole('option', { name: /Alien RPG/ }).click()
  const runSystems = page.locator('#field-runSystems').getByRole('combobox')
  await runSystems.click()
  await page.getByRole('option', { name: /Mothership/ }).click()

  const photo = await sharp({
    create: { background: '#315f48', channels: 4, height: 640, width: 640 },
  })
    .png()
    .toBuffer()
  await page.getByLabel('Zdjęcie', { exact: true }).setInputFiles({
    buffer: photo,
    mimeType: 'image/png',
    name: 'wizytowka.png',
  })
  await expect(page.getByAltText('Zdjęcie wizytówki')).toHaveAttribute('src', /^data:image\/png/)

  await page.locator('#field-publicName').fill('Celina E2E')
  const publishResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' &&
      /^\/api\/member-profiles\/\d+$/.test(new URL(response.url()).pathname),
  )
  await page.getByRole('button', { name: /^Opublikuj/ }).click()
  const response = await publishResponse
  expect(response.ok()).toBe(true)
  const { doc }: { doc: MemberProfile } = await response.json()
  await expect(
    page.locator('.doc-controls__status').getByText('Opublikowano', { exact: true }),
  ).toBeVisible({ timeout: 20_000 })

  await page.goto(`/members/${doc.slug}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Celina E2E' })).toBeVisible()
  await expect(
    page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Gram w' }) })
      .locator('.memberChips'),
  ).toHaveText('Alien RPG')
  await expect(
    page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Prowadzę' }) })
      .locator('.memberChips'),
  ).toHaveText('Mothership')
  const publishedPhoto = page.locator('img[src*="/photo/"]').first()
  await expect(publishedPhoto).toBeVisible()
  const photoURL = await publishedPhoto.getAttribute('src')
  expect((await page.request.get(photoURL!)).ok()).toBe(true)
})

test('shows the profile address and automatically resolved display locations in the sidebar', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await login({ page, user: profileOwnerUser })
  await page.goto('/admin/profile')

  await expect(page.getByRole('textbox', { name: 'Funkcje' })).toHaveValue(
    'Opiekunka nowych klubowiczów',
  )
  await expect(page.locator('.wkf-profile-sidebar-field')).toContainText(
    `/members/${ownerProfile.slug}`,
  )
  await expect(page.locator('.wkf-profile-usage')).toContainText(`/members/${ownerProfile.slug}`)
  await expect(page.locator('.wkf-profile-usage')).toContainText('/members')
  await expect(page.locator('.wkf-profile-usage')).toContainText(embeddedPage.title)
})

test('does not expose profile controls to a user without the member role', async ({ page }) => {
  await login({ page, user: ordinaryUser })
  await page.goto('/admin/account')

  await expect(page.getByRole('link', { name: 'Wizytówka publiczna' })).toHaveCount(0)
  await page.locator('.wkf-user-menu__trigger').click()
  await expect(
    page.locator('.wkf-user-menu__popup').getByText('Wizytówka', { exact: true }),
  ).toHaveCount(0)

  await page.goto('/admin/profile')
  await expect(page).toHaveURL('/admin/account')
})
