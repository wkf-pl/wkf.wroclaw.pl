import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'

import config from '@/payload.config'
import { login } from '../helpers/login'
import { editorTestUser } from '../helpers/seedUser'

test('creates and edits a related group in a drawer while preserving the parent tag', async ({
  page,
}) => {
  const payload = await getPayload({ config })
  const fixture = `drawer-config-${Date.now()}`
  const groupName = `${fixture}-group`
  const tagName = `${fixture}-tag`
  const renamedGroup = `${groupName}-updated`

  try {
    await login({ page, user: editorTestUser })
    await page.goto('/admin/collections/tags/create')
    const tagNameInput = page.locator('#field-name').first()
    await tagNameInput.fill(tagName)
    await page.locator('#group-add-new button').first().click()
    const drawer = page.locator('.doc-drawer.drawer--is-open')
    await drawer.locator('#field-name').fill(groupName)
    await expect(drawer.locator('#field-slug')).toBeEditable()
    await drawer.getByRole('button', { name: 'Zapisz', exact: true }).click()
    const relation = page.locator('#field-group')
    await expect(relation).toContainText(groupName)
    await expect(tagNameInput).toHaveValue(tagName)

    await drawer.locator('.doc-drawer__header-close').click()
    await expect(drawer).toBeHidden()
    await relation.getByRole('button', { name: `Edytuj ${groupName}` }).click()
    await expect(drawer.locator('#field-name')).toHaveValue(groupName)
    await drawer.locator('#field-name').fill(renamedGroup)
    await drawer.getByRole('button', { name: 'Zapisz', exact: true }).click()
    await expect(relation).toContainText(renamedGroup)
    await expect(tagNameInput).toHaveValue(tagName)
    await drawer.locator('.doc-drawer__header-close').click()
    await expect(drawer).toBeHidden()
    await page.getByRole('button', { name: 'Zapisz', exact: true }).click()
    await expect(page).toHaveURL(/\/admin\/collections\/tags\/\d+$/u)
    await page.reload()
    await expect(relation).toContainText(renamedGroup)
    await expect(tagNameInput).toHaveValue(tagName)
  } finally {
    await payload.delete({ collection: 'tags', where: { name: { equals: tagName } } })
    await payload.delete({
      collection: 'tag-groups',
      where: { name: { in: [groupName, renamedGroup] } },
    })
  }
})
