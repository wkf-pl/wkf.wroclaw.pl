import { randomUUID } from 'node:crypto'

import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'

import config from '@/payload.config'
import { login } from '../helpers/login'
import { editorTestUser } from '../helpers/seedUser'

test.use({ actionTimeout: 15_000 })

test('validates and saves a list of tags in the selected group', async ({ page, request }) => {
  test.setTimeout(90_000)
  const payload = await getPayload({ config })
  const run = randomUUID().slice(0, 8)
  const crossGroupName = `GURPS E2E ${run}`
  const nameWithComma = 'Kult, Boskość utracona'
  const destination = await payload.create({
    collection: 'tag-groups',
    data: { name: `Import E2E ${run}`, slug: `tag-bulk-import-e2e-${run}` },
  })
  const other = await payload.create({
    collection: 'tag-groups',
    data: { name: `Inna grupa E2E ${run}`, slug: `tag-bulk-other-e2e-${run}` },
  })
  const endpoint = '/api/tags/bulk-create'
  const readTagNames = async () => {
    const { docs } = await payload.find({
      collection: 'tags',
      depth: 0,
      pagination: false,
      sort: 'name',
      where: { group: { equals: destination.id } },
    })
    return docs.map(({ name }) => name)
  }

  try {
    await payload.create({
      collection: 'tags',
      data: {
        group: destination.id,
        name: 'Daggerheart',
        slug: `custom-import-daggerheart-${run}`,
      },
    })
    await payload.create({
      collection: 'tags',
      data: { group: other.id, name: crossGroupName, slug: `gurps-e2e-${run}` },
    })
    expect(
      (await request.post(endpoint, { data: { group: destination.id, names: 'Kult' } })).status(),
    ).toBe(403)

    await login({ page, user: editorTestUser })
    await page.goto('/admin/collections/tags')
    const listHeader = page.locator('header').filter({
      has: page.getByRole('heading', { name: 'Tagi', exact: true }),
    })
    const openDrawer = listHeader.getByRole('button', { name: 'Dodaj masowo' })
    await expect(listHeader.locator('a + button', { hasText: 'Dodaj masowo' })).toBeVisible()
    await openDrawer.press('Enter')
    const drawer = page.getByRole('dialog').filter({
      has: page.getByRole('heading', { name: 'Dodaj tagi masowo' }),
    })
    const groupField = drawer.getByRole('combobox', { name: /Grupa tagów/ })
    const nameInput = drawer.getByRole('textbox', { name: 'Podaj nazwę tagu' })
    const submit = drawer.getByRole('button', { name: 'Dodaj tagi', exact: true })
    const next = drawer.getByRole('button', { name: 'Dalej' })
    await expect(next).toBeDisabled()
    await expect(nameInput).toHaveCount(0)
    await groupField.click()
    await page.getByRole('option', { name: destination.name, exact: true }).click()
    await expect(nameInput).toHaveCount(0)
    await next.click()
    await expect(nameInput).toBeEditable()
    await expect(nameInput).toHaveAttribute('type', 'text')
    await expect(nameInput).toHaveAccessibleDescription(/Enter/)
    await nameInput.pressSequentially('Kult,')
    await expect(nameInput).toHaveValue('Kult,')
    await expect(drawer.getByRole('list', { name: 'Tagi do dodania' })).toHaveCount(0)
    await expect(submit).toBeDisabled()
    await nameInput.fill(nameWithComma)
    await nameInput.press('Enter')
    await expect(nameInput).toHaveValue('')
    await expect(
      drawer.getByRole('button', { name: `Usuń tag ${nameWithComma}`, exact: true }),
    ).toBeVisible()
    const queuedTags = drawer.getByRole('list', { name: 'Tagi do dodania' })
    const regularInputBackground = await nameInput.evaluate(
      (input) => getComputedStyle(input).backgroundColor,
    )
    for (const { name, message } of [
      { name: nameWithComma.toLowerCase(), message: 'Powtórzenie na liście.' },
      { name: 'DAGGERHEART', message: 'Tag już istnieje w tej grupie.' },
      { name: '!!!', message: 'Z tej nazwy nie można utworzyć adresu tagu.' },
    ]) {
      await nameInput.fill(name)
      await nameInput.press('Enter')
      await expect(nameInput).toHaveValue(name)
      await expect(nameInput).toHaveAttribute('aria-invalid', 'true')
      await expect(nameInput).toHaveAccessibleDescription(new RegExp(message))
      await expect(drawer.getByRole('alert').filter({ hasText: message })).toBeVisible()
      await expect(nameInput).not.toHaveCSS('background-color', regularInputBackground)
      await expect(queuedTags.getByRole('listitem')).toHaveCount(1)
      await expect(submit).toBeDisabled()
    }
    expect(await readTagNames()).toEqual(['Daggerheart'])

    await nameInput.fill('')
    await expect(nameInput).not.toHaveAttribute('aria-invalid', 'true')
    await expect(drawer.getByRole('alert')).toHaveCount(0)
    await expect(submit).toBeEnabled()
    for (const name of [crossGroupName, '  Dragonbane  ']) {
      await nameInput.fill(name)
      await expect(submit).toBeDisabled()
      await nameInput.press('Enter')
    }
    await expect(drawer.getByRole('button', { name: `Usuń tag ${crossGroupName}` })).toBeVisible()
    expect(await readTagNames()).toEqual(['Daggerheart'])

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(nameInput).toBeInViewport()
    await expect(submit).toBeInViewport()
    await submit.click()
    await expect(page.getByText('Dodano tagi (3).')).toBeVisible()
    await expect(drawer).toHaveCount(0)
    expect(await readTagNames()).toEqual([
      'Daggerheart',
      'Dragonbane',
      crossGroupName,
      nameWithComma,
    ])
    await expect(
      page.getByRole('row').filter({ hasText: 'Dragonbane' }).filter({ hasText: destination.name }),
    ).toBeVisible({ timeout: 15_000 })

    const headers = { Origin: new URL(page.url()).origin }
    const concurrentRequests = ['Brindlewood Bay', 'brindlewood bay'].map((name) =>
      page.request.post(endpoint, { data: { group: destination.id, names: name }, headers }),
    )
    const statuses = (await Promise.all(concurrentRequests)).map((response) => response.status())
    expect(statuses.sort()).toEqual([201, 409])
  } finally {
    for (const { id } of [destination, other]) {
      const { docs } = await payload.find({
        collection: 'tags',
        depth: 0,
        pagination: false,
        select: {},
        where: { group: { equals: id } },
      })
      if (docs.length) {
        await payload.delete({
          collection: 'tags',
          where: { id: { in: docs.map((tag) => tag.id) } },
        })
      }
      await payload.delete({ collection: 'tag-groups', id })
    }
  }
})
