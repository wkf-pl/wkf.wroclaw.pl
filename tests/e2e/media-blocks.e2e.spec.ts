import { crc32 } from 'node:zlib'

import { expect, test } from '@playwright/test'
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'

import { getMediaCategoryWhere } from '@/modules/media/media-categories'
import config from '@/payload.config'
import type { Media, User } from '@/payload-types'
import { getStorageContainerClient } from '@/storage/get-storage-container-client'

import { login } from '../helpers/login'
import { administratorTestUser, editorTestUser } from '../helpers/seedUser'

const fixtureRunID = Date.now()
const pageSlug = `e2e-media-blocks-page-${fixtureRunID}`
const aliasSlug = `e2e-media-pdf-${fixtureRunID}`
const postSlug = `e2e-media-blocks-post-${fixtureRunID}`
const metadataTestAlt = `E2E metadata test ${fixtureRunID}`
const filenames = [
  'e2e-gallery-first.png',
  'e2e-gallery-second.png',
  'e2e-attachment.pdf',
  'e2e-drawer.zip',
]
const testPDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\nxref\n0 1\n0000000000 65535 f\n%%EOF\n',
)

let payload: Payload
let author: User
let firstImage: Media
let secondImage: Media
let attachment: Media
let archive: Media

test.beforeAll(async () => {
  test.setTimeout(30_000)
  payload = await getPayload({ config })
  await cleanupContent()

  const users = await payload.find({
    collection: 'users',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    where: { email: { equals: editorTestUser.email } },
  })
  if (!users.docs[0]) {
    throw new Error('Missing E2E editor user.')
  }
  author = users.docs[0]

  const firstImageData = await sharp({
    create: { background: '#193f5c', channels: 4, height: 800, width: 1200 },
  })
    .png()
    .toBuffer()
  const secondImageData = await sharp({
    create: { background: '#d79a2b', channels: 4, height: 800, width: 1200 },
  })
    .png()
    .toBuffer()

  ;[firstImage, secondImage, attachment, archive] = await Promise.all([
    createMedia(firstImageData, 'image/png', filenames[0], 'Pierwszy podpis galerii'),
    createMedia(secondImageData, 'image/png', filenames[1], 'Drugi podpis galerii'),
    createMedia(testPDF, 'application/pdf', filenames[2], 'Opis załącznika PDF'),
    createMedia(createStoredZip(256), 'application/zip', filenames[3], 'Archiwum ZIP'),
  ])

  await Promise.all([
    payload.create({
      collection: 'pages',
      data: {
        _status: 'published',
        author: author.id,
        layout: [
          {
            blockType: 'heading',
            heading: 'Galeria testowa',
            headingLevel: 'h2',
          },
          {
            blockType: 'mediaGallery',
            items: [{ media: firstImage.id }, { media: secondImage.id }],
            pageSize: 12,
            pagination: false,
            selectionMode: 'manual',
            view: 'grid',
          },
          {
            blockType: 'heading',
            heading: 'Pliki testowe',
            headingLevel: 'h2',
          },
          {
            blockType: 'attachments',
            items: [{ media: attachment.id }],
            pageSize: 12,
            pagination: false,
            selectionMode: 'manual',
            view: 'list',
          },
        ],
        slug: pageSlug,
        title: 'E2E media blocks page',
      },
      overrideAccess: true,
    }),
    payload.create({
      collection: 'posts',
      data: {
        _status: 'published',
        author: author.id,
        excerpt: 'E2E media block pagination.',
        layout: [
          {
            blockType: 'heading',
            heading: 'Pliki we wpisie',
            headingLevel: 'h2',
          },
          {
            blockType: 'attachments',
            items: [{ media: firstImage.id }, { media: attachment.id }],
            pageSize: 1,
            pagination: true,
            selectionMode: 'manual',
            view: 'list',
          },
        ],
        slug: postSlug,
        title: 'E2E media blocks post',
      },
      overrideAccess: true,
    }),
  ])
})

test.afterAll(async () => {
  if (payload) {
    await cleanupContent()
  }
})

test('opens the media index with the image filter and searches within the selected category', async ({
  page,
}) => {
  await login({ page, user: editorTestUser })

  const indexPath = '/admin/collections/media'
  const listRequests: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname === indexPath && request.headers().rsc === '1') {
      listRequests.push(request.url())
    }
  })
  await page.goto(`${indexPath}?search=e2e-`)
  const table = page.getByRole('table')
  const categoryTabs = page.getByLabel('Typ pliku')
  await expect(table.getByText(firstImage.filename!, { exact: true })).toBeVisible()
  await expect(table.getByText(attachment.filename!, { exact: true })).toHaveCount(0)
  await expect(page).toHaveURL((url) =>
    [...url.searchParams.keys()].some((name) => name.startsWith('where[mimeType]')),
  )
  expect(listRequests).toHaveLength(0)

  await categoryTabs.getByRole('button', { name: 'Dokumenty' }).click()
  await expect(table.getByText(attachment.filename!, { exact: true })).toBeVisible()
  await expect(table.getByText(firstImage.filename!, { exact: true })).toHaveCount(0)

  await page.locator('#search-filter-input').fill('e2e-attachment')
  await expect(page).toHaveURL((url) => url.searchParams.get('search') === 'e2e-attachment')
  await expect(table.getByText(attachment.filename!, { exact: true })).toBeVisible()
  await page.reload()
  await expect(table.getByText(attachment.filename!, { exact: true })).toBeVisible()
})

test('selects a PDF as an alias target and opens it anonymously', async ({ page, request }) => {
  await login({ page, user: editorTestUser })
  await page.goto('/admin/collections/url-aliases/create')
  await page.locator('#field-slug').fill(aliasSlug)

  const targetRow = page.locator('.wkf-url-alias-target')
  await expect(targetRow.getByRole('combobox', { name: 'Typ' })).toBeAttached()
  await targetRow.locator('.field-type.select .rs__control').click()
  await page.getByRole('option', { name: 'Media', exact: true }).click()

  const target = targetRow.locator('.field-type.relationship')
  await target.getByRole('combobox').click()
  await target.getByRole('combobox').fill(attachment.filename!)
  await page.getByRole('option', { name: attachment.filename!, exact: true }).click()
  await expect(page.getByText('Cel dokumentu', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Zapisz', exact: true }).click()
  await expect(page).toHaveURL(/\/admin\/collections\/url-aliases\/\d+$/)

  const redirect = await request.get(`/${aliasSlug}?source=menu&source=footer`, { maxRedirects: 0 })
  expect(redirect.status()).toBe(307)
  expect(redirect.headers().location).toBe(
    `/api/media/file/${encodeURIComponent(attachment.filename!)}?source=menu&source=footer`,
  )
  const pdf = await request.get(`/${aliasSlug}`)
  expect(pdf.status()).toBe(200)
  expect(pdf.headers()['content-type']).toBe('application/pdf')
  expect(await pdf.body()).toEqual(testPDF)

  const download = await request.get(`/${aliasSlug}?download=1`)
  expect(download.headers()['content-disposition']).toMatch(/^attachment;/)

  const oldStatute = '/dokumenty/statut-wroclawskiego-klubu-fantastyki'
  for (const path of [oldStatute, `${oldStatute}/plik/7`]) {
    const response = await request.get(path, { maxRedirects: 0 })
    expect(response.status()).toBe(308)
    expect(response.headers().location).toBe('/statut')
  }
  const resolution = await request.get('/dokumenty/o-zalozeniu-wroclawskiego-klubu-fantastyki')
  expect(resolution.status()).toBe(404)
})

test('enables metadata cleaning again for each selected image', async ({ page }) => {
  await login({ page, user: editorTestUser })
  await page.goto('/admin/collections/media/create')
  const file = page.locator('input[type="file"]')
  const jpeg = await sharp({
    create: { background: '#193f5c', channels: 3, height: 64, width: 96 },
  })
    .jpeg()
    .withExif({ IFD0: { Artist: 'Example Artist' } })
    .toBuffer()
  const metadata = page.getByRole('switch', { name: /Usuń dodatkowe metadane zdjęcia/ })

  await file.setInputFiles({ name: 'metadata-first.jpg', mimeType: 'image/jpeg', buffer: jpeg })
  await expect(metadata).toBeChecked()
  await metadata.uncheck()
  await expect(metadata).not.toBeChecked()
  await page.locator('.file-field__remove').click()
  await file.setInputFiles({ name: 'metadata-second.jpg', mimeType: 'image/jpeg', buffer: jpeg })
  await expect(metadata).toBeChecked()

  await metadata.uncheck()
  await page.getByRole('textbox', { name: /Tekst alternatywny/ }).fill(metadataTestAlt)
  const [save] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/media' && response.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Zapisz', exact: true }).click(),
  ])
  expect(save.ok()).toBe(true)
  const { doc } = (await save.json()) as { doc: Media }
  expect(doc.mimeType).toBe('image/webp')
  const output = await page.request.get(doc.url!)
  expect(output.ok()).toBe(true)
  expect((await sharp(await output.body()).metadata()).exif?.includes('Example Artist')).toBe(true)
  const container = getStorageContainerClient()
  expect(await container.getBlobClient('metadata-second.jpg').exists()).toBe(false)

  const filename = `metadata-api-${fixtureRunID}.jpg`
  const apiSave = await page.request.post('/api/media', {
    headers: { origin: new URL(page.url()).origin },
    multipart: {
      _payload: JSON.stringify({ alt: metadataTestAlt }),
      file: { name: filename, mimeType: 'image/jpeg', buffer: jpeg },
    },
  })
  expect(apiSave.ok(), await apiSave.text()).toBe(true)
  const { doc: apiImage } = (await apiSave.json()) as { doc: Media }
  const apiOutput = await page.request.get(apiImage.url!)
  expect(apiOutput.ok()).toBe(true)
  expect((await sharp(await apiOutput.body()).metadata()).exif).toBeUndefined()
  expect(await container.getBlobClient(filename).exists()).toBe(false)

  const edited = await page.request.patch(`/api/media/${apiImage.id}`, {
    data: { description: 'Opis po edycji metadanych rekordu' },
    headers: { origin: new URL(page.url()).origin },
  })
  expect(edited.ok(), await edited.text()).toBe(true)
  const { doc: editedImage } = (await edited.json()) as { doc: Media }
  expect(editedImage.filename).toBe(apiImage.filename)
  expect(editedImage.imageVariants).toEqual(apiImage.imageVariants)
})

test('offers upload guidance and saves AVIF files byte for byte', async ({ page }) => {
  await login({ page, user: editorTestUser })
  await page.goto('/admin/collections/media/create')
  await expect(page.getByText(/Preferowane formaty to WebP i AVIF/)).toBeVisible()
  await expect(page.getByText(/Obrazy mogą mieć do 10 MB/)).toBeVisible()
  const file = page.locator('input[type="file"]')
  await expect(file).toHaveAttribute('accept', /application\/zip/)
  const buffer = await sharp({
    create: { background: '#193f5c', channels: 3, height: 320, width: 600 },
  })
    .avif()
    .withExif({ IFD0: { Artist: 'Example Artist' } })
    .toBuffer()
  await file.setInputFiles({
    name: `original-${fixtureRunID}.avif`,
    mimeType: 'image/avif',
    buffer,
  })
  await expect(page.getByRole('switch', { name: /Usuń dodatkowe metadane zdjęcia/ })).toHaveCount(0)
  await page.getByRole('textbox', { name: /Tekst alternatywny/ }).fill(metadataTestAlt)
  const [save] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/media' && response.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Zapisz', exact: true }).click(),
  ])
  expect(save.ok(), await save.text()).toBe(true)
  const { doc } = (await save.json()) as { doc: Media }
  expect(doc).toMatchObject({ height: 320, mimeType: 'image/avif', width: 600 })
  expect(doc.imageVariants).toBeFalsy()
  const download = await page.request.get(doc.url!)
  expect(download.ok()).toBe(true)
  expect(download.headers()['content-type']).toBe('image/avif')
  expect((await download.body()).equals(buffer)).toBe(true)
})

test('explains why an oversized image cannot be processed', async ({ page }) => {
  await login({ page, user: editorTestUser })
  await page.goto('/admin/collections/media/create')
  const buffer = await sharp({
    create: { background: '#193f5c', channels: 3, height: 3500, width: 4000 },
  })
    .jpeg()
    .toBuffer()
  await page.locator('input[type="file"]').setInputFiles({
    name: 'too-many-pixels.jpg',
    mimeType: 'image/jpeg',
    buffer,
  })
  await page.getByRole('textbox', { name: /Tekst alternatywny/ }).fill(metadataTestAlt)
  await page.getByRole('button', { name: 'Zapisz', exact: true }).click()
  await expect(
    page.getByText(/Obraz ma zbyt dużo pikseli.*Zmniejsz.*archiwum ZIP do 20 MB/),
  ).toBeVisible()

  const rejected = await page.request.post('/api/media', {
    headers: { origin: new URL(page.url()).origin },
    multipart: {
      _payload: JSON.stringify({ alt: metadataTestAlt }),
      file: { name: 'too-large.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(10_000_001) },
    },
  })
  expect(rejected.status()).toBe(413)
  expect(await rejected.text()).toContain('Plik obrazu jest za duży (limit 10 MB)')
})

test('saves and serves ZIP attachments and rejects archives over 20 MB', async ({ page }) => {
  await login({ page, user: editorTestUser })
  const headers = { origin: new URL(page.url()).origin }
  const buffer = createStoredZip(20_000_000)
  const save = await page.request.post('/api/media', {
    headers,
    multipart: {
      _payload: JSON.stringify({ alt: metadataTestAlt }),
      file: {
        name: `attachment-${fixtureRunID}.zip`,
        mimeType: 'application/x-zip-compressed',
        buffer,
      },
    },
  })
  expect(save.ok(), await save.text()).toBe(true)
  const { doc } = (await save.json()) as { doc: Media }
  expect(doc.mimeType).toBe('application/zip')
  const download = await page.request.get(doc.url!)
  expect(download.ok()).toBe(true)
  expect(download.headers()['content-type']).toBe('application/zip')
  expect((await download.body()).equals(buffer)).toBe(true)

  const rejected = await page.request.post('/api/media', {
    headers,
    multipart: {
      _payload: JSON.stringify({ alt: metadataTestAlt }),
      file: {
        name: 'too-large.zip',
        mimeType: 'application/zip',
        buffer: Buffer.alloc(20_000_001),
      },
    },
  })
  expect(rejected.status()).toBe(413)
  expect(await rejected.text()).toContain('Maksymalny rozmiar to 20 MB')
})

test('opens gallery images in a captioned and zoomable lightbox', async ({ page }) => {
  await page.goto(`/${pageSlug}`)

  await expect(page.getByRole('heading', { name: 'Galeria testowa' })).toBeVisible()
  const image = page.getByRole('img', { name: filenames[0], exact: true })
  await expect(image).toHaveAttribute('srcset', /480w/)
  const variantURL = await image.getAttribute('src')
  const variant = await page.request.get(variantURL!)
  expect(variant.ok()).toBe(true)
  expect(variant.headers()['content-type']).toBe('image/webp')
  const etag = variant.headers().etag
  expect(
    (await page.request.get(variantURL!, { headers: { 'If-None-Match': etag } })).status(),
  ).toBe(304)
  const download = await page.request.get(firstImage.url!)
  expect(download.ok()).toBe(true)
  expect((await sharp(await download.body()).metadata()).width).toBe(1200)
  await page.getByRole('button', { name: `Otwórz obraz: ${filenames[0]}` }).click()

  const lightbox = page.locator('.yarl__root')
  await expect(lightbox).toBeVisible()
  await expect(lightbox).toContainText('Pierwszy podpis galerii')
  await expect(lightbox.getByRole('button', { name: 'Powiększ' })).toBeVisible()
  await expect(lightbox.getByRole('button', { name: 'Pobierz' })).toBeVisible()
  await lightbox.getByRole('button', { name: 'Następny obraz' }).click()
  await expect(lightbox).toContainText('Drugi podpis galerii')
  await page.keyboard.press('Escape')
  await expect(lightbox).toBeHidden()
})

test('opens an attachment in a new tab and displays its description', async ({ page }) => {
  await page.goto(`/${pageSlug}`)

  const attachmentLink = page.getByRole('link', { name: /e2e-attachment\.pdf/ })
  await expect(attachmentLink).toContainText('Opis załącznika PDF')
  await expect(attachmentLink.locator('[data-icon-name="file-pdf"]')).toBeVisible()
  await expect(attachmentLink).toHaveAttribute('target', '_blank')

  const popupPromise = page.waitForEvent('popup')
  await attachmentLink.click()
  const popup = await popupPromise
  await expect.poll(() => popup.url()).toContain(filenames[2])
  await popup.close()
})

test('shares an attachment view between the editor preview and public page', async ({ page }) => {
  test.setTimeout(120_000)
  const template = await payload.create({
    collection: 'listing-views',
    data: {
      _status: 'published',
      name: `Kafelki plików E2E ${fixtureRunID}`,
      settings: { form: 'tile', layout: 'static', columns: 2, information: { image: true } },
    },
  })
  const {
    docs: [document],
  } = await payload.find({
    collection: 'pages',
    depth: 0,
    where: { slug: { equals: pageSlug } },
  })

  try {
    await login({ page, user: editorTestUser })
    await page.goto(`/admin/collections/pages/${document.id}`)
    const row = page.locator('#field-layout .blocks-field__row').last()
    const templateSelect = row.getByLabel('Szablon widoku', { exact: true })
    await expect(templateSelect).toBeVisible()
    await templateSelect
      .locator('xpath=ancestor::div[contains(@class, "field-type")][1]')
      .locator('.rs__control')
      .click()
    await page.getByRole('option', { name: template.name, exact: true }).click()
    await row.locator('summary').filter({ hasText: 'Podgląd wyników' }).click()

    const preview = row.frameLocator('iframe[title="Podgląd wyników Listingu"]')
    const previewTile = preview.locator('.contentList-tiles .contentTile')
    await expect(previewTile.getByRole('link', { name: attachment.filename! })).toBeVisible({
      timeout: 20_000,
    })
    await expect(previewTile.locator('[data-icon-name="file-pdf"]')).toBeVisible()
    await row.getByRole('button', { name: 'Wąski' }).click()
    const fileIcon = previewTile.locator('[data-icon-name="file-pdf"]')
    const fileTitle = previewTile.getByRole('heading', { name: attachment.filename! })
    const iconBounds = await fileIcon.boundingBox()
    const titleBounds = await fileTitle.boundingBox()
    expect(iconBounds).not.toBeNull()
    expect(titleBounds).not.toBeNull()
    expect(iconBounds!.y + iconBounds!.height).toBeLessThan(titleBounds!.y)

    await page.getByRole('button', { name: 'Opublikuj zmiany', exact: true }).click()
    await expect
      .poll(async () => {
        const published = await payload.findByID({ collection: 'pages', id: document.id, depth: 0 })
        const block = published.layout?.find(({ blockType }) => blockType === 'attachments')
        return block?.blockType === 'attachments' ? block.appearance : undefined
      })
      .toMatchObject({ preset: `shared:${template.id}` })

    await page.goto(`/${pageSlug}`)
    const tile = page.locator('.mediaBlock-attachments .contentTile')
    await expect(tile.locator('[data-icon-name="file-pdf"]')).toBeVisible()
    await expect(tile.getByRole('link', { name: attachment.filename! })).toHaveAttribute(
      'target',
      '_blank',
    )

    await login({ page, user: administratorTestUser })
    await page.goto(`/admin/collections/listing-views/${template.id}`)
    const table = page.getByRole('table', { name: 'Użycie szablonu' })
    const attachmentUsage = table.getByRole('row', { name: /Załączniki/ })
    await expect(attachmentUsage).toContainText(document.title)
    await attachmentUsage.getByRole('checkbox').check()
    await page.getByLabel('Zmień szablon na').selectOption('detach')
    await page.getByRole('button', { name: 'Zastosuj do zaznaczonych (1)' }).click()
    await expect(table).toHaveCount(0)
    await page.goto(`/${pageSlug}`)
    await expect(tile.locator('[data-icon-name="file-pdf"]')).toBeVisible()

    await payload.update({
      collection: 'pages',
      id: document.id,
      data: {
        _status: 'published',
        layout: document.layout?.map((block) =>
          block.blockType === 'attachments'
            ? {
                ...block,
                appearance: {
                  preset: 'custom',
                  overrides: {
                    layout: 'carousel',
                    form: 'horizontal',
                    information: { image: true },
                  },
                },
                items: [{ media: attachment.id }, { media: firstImage.id }],
                pageSize: 2,
                pagination: true,
              }
            : block,
        ),
      },
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.reload()
    const carousel = page.getByRole('region', { name: 'Karuzela treści' })
    await expect(
      carousel.getByRole('link', { name: attachment.filename!, exact: true }),
    ).toBeVisible()
    await expect(carousel.locator('[data-icon-name="file-pdf"]')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Następna', exact: true })).toHaveCount(0)
    await carousel.getByRole('button', { name: `Pokaż: ${firstImage.filename}` }).click()
    await expect(
      carousel.getByRole('link', { name: firstImage.filename!, exact: true }),
    ).toBeVisible()
  } finally {
    await payload.update({
      collection: 'pages',
      id: document.id,
      data: { _status: 'published', layout: document.layout },
    })
    await payload.delete({ collection: 'listing-views', id: template.id })
  }
})

test('keeps block pagination working on a single post route', async ({ page }) => {
  await page.goto(`/blog/${postSlug}`)

  const nextPage = page.getByRole('link', { name: 'Następna' })
  await expect(nextPage).toHaveAttribute('href', /attachments_.+=2/)
  await nextPage.click()
  await expect(page).toHaveURL(/attachments_.+=2/)
  await expect(page.getByText(filenames[2], { exact: true })).toBeVisible()
})

test(
  'invalidates cached media block data after a Payload update',
  { tag: '@public-cache' },
  async ({ page }) => {
    await page.goto(`/${pageSlug}`)
    await expect(page.getByRole('link', { name: /e2e-attachment\.pdf/ })).toContainText(
      'Opis załącznika PDF',
    )

    await login({ page, user: editorTestUser })
    const updateResponse = await updateMediaDescription(
      page,
      attachment.id,
      'Opis po unieważnieniu cache',
    )
    expect(updateResponse.ok, updateResponse.body).toBe(true)

    try {
      await page.goto(`/${pageSlug}`)
      await expect(page.getByRole('link', { name: /e2e-attachment\.pdf/ })).toContainText(
        'Opis po unieważnieniu cache',
      )
    } finally {
      const restoreResponse = await updateMediaDescription(
        page,
        attachment.id,
        'Opis załącznika PDF',
      )
      expect(restoreResponse.ok, restoreResponse.body).toBe(true)
    }
  },
)

async function createMedia(
  data: Buffer,
  mimetype: string,
  filename: string,
  description: string,
): Promise<Media> {
  return payload.create({
    collection: 'media',
    data: { alt: filename, description, uploadedBy: author.id },
    file: { data, mimetype, name: filename, size: data.length },
    overrideAccess: true,
  })
}

async function updateMediaDescription(
  page: import('@playwright/test').Page,
  mediaID: number,
  description: string,
): Promise<{ body: string; ok: boolean }> {
  return page.evaluate(
    async ({ description, mediaID }) => {
      const response = await fetch(`/api/media/${mediaID}`, {
        body: JSON.stringify({ description }),
        headers: { 'content-type': 'application/json' },
        method: 'PATCH',
      })
      return { body: await response.text(), ok: response.ok }
    },
    { description, mediaID },
  )
}

function createStoredZip(sizeInBytes: number): Buffer {
  const name = Buffer.from('file.bin')
  const localHeader = Buffer.alloc(30 + name.length)
  const directoryHeader = Buffer.alloc(46 + name.length)
  const directoryEnd = Buffer.alloc(22)
  const contents = Buffer.alloc(
    sizeInBytes - localHeader.length - directoryHeader.length - directoryEnd.length,
  )
  const checksum = crc32(contents)

  localHeader.writeUInt32LE(0x04034b50, 0)
  localHeader.writeUInt16LE(20, 4)
  localHeader.writeUInt32LE(checksum, 14)
  localHeader.writeUInt32LE(contents.length, 18)
  localHeader.writeUInt32LE(contents.length, 22)
  localHeader.writeUInt16LE(name.length, 26)
  name.copy(localHeader, 30)

  directoryHeader.writeUInt32LE(0x02014b50, 0)
  directoryHeader.writeUInt16LE(20, 4)
  directoryHeader.writeUInt16LE(20, 6)
  directoryHeader.writeUInt32LE(checksum, 16)
  directoryHeader.writeUInt32LE(contents.length, 20)
  directoryHeader.writeUInt32LE(contents.length, 24)
  directoryHeader.writeUInt16LE(name.length, 28)
  name.copy(directoryHeader, 46)

  directoryEnd.writeUInt32LE(0x06054b50, 0)
  directoryEnd.writeUInt16LE(1, 8)
  directoryEnd.writeUInt16LE(1, 10)
  directoryEnd.writeUInt32LE(directoryHeader.length, 12)
  directoryEnd.writeUInt32LE(localHeader.length + contents.length, 16)

  return Buffer.concat([localHeader, contents, directoryHeader, directoryEnd])
}

async function cleanupContent(): Promise<void> {
  await Promise.all([
    payload.delete({
      collection: 'url-aliases',
      overrideAccess: true,
      where: { slug: { equals: aliasSlug } },
    }),
    payload.delete({
      collection: 'pages',
      overrideAccess: true,
      where: { slug: { equals: pageSlug } },
    }),
    payload.delete({
      collection: 'posts',
      overrideAccess: true,
      where: { slug: { equals: postSlug } },
    }),
  ])
  await payload.delete({
    collection: 'media',
    overrideAccess: true,
    where: { alt: { in: [...filenames, metadataTestAlt] } },
  })
}

for (const restricted of [false, true]) {
  const field = restricted ? 'image-only' : 'unrestricted'
  test(`filters the first media drawer request and keeps the ${field} field constraints across tabs`, async ({
    page,
  }) => {
    await login({ page, user: editorTestUser })
    await page.goto(
      restricted ? '/admin/collections/pages/create' : '/admin/collections/partners/create',
    )
    if (restricted) {
      await page.locator('#field-layout > .blocks-field__drawer-toggler').click()
      await page.getByTitle('Karta', { exact: true }).click()
    }

    const requests: string[] = []
    page.on('request', (request) => {
      const body = request.postData()
      if (body?.includes('"render-list"')) requests.push(body)
    })
    const toggle = restricted
      ? page.locator('#field-layout [id$="__image"] .upload__listToggler')
      : page.locator('#field-heroImage .upload__listToggler')
    const drawer = page.locator('.list-drawer.drawer--is-open')
    const tabs = drawer.getByLabel('Typ pliku')
    const image = drawer.getByText(firstImage.filename!, { exact: true })
    const pdf = drawer.getByText(attachment.filename!, { exact: true })
    const zip = drawer.getByText(archive.filename!, { exact: true })
    const images = getMediaCategoryWhere('images')
    const documents = getMediaCategoryWhere('documents')
    const other = getMediaCategoryWhere('other')

    await toggle.click()
    await expect(image).toBeVisible()
    await expect(pdf).toHaveCount(0)
    await expect(tabs.getByRole('button', { name: 'Obrazy' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(requests).toHaveLength(1)
    expect(requests[0]).toContain(JSON.stringify(images))

    for (const [label, category] of [
      ['Dokumenty', documents],
      ['Obrazy', images],
      ['Inne', other],
    ] as const) {
      const received = page.waitForResponse(
        (response) => response.request().postData()?.includes('"render-list"') === true,
      )
      await tabs.getByRole('button', { name: label }).click()
      const response = await received
      expect(response.ok()).toBe(true)
      const body = response.request().postData()!
      expect(body).toContain(JSON.stringify(category))
      if (restricted) expect(body).toContain(JSON.stringify(images))
      await expect(tabs.getByRole('button', { name: label })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      for (const [file, visible] of [
        [image, label === 'Obrazy'],
        [pdf, !restricted && label === 'Dokumenty'],
        [zip, !restricted && label === 'Inne'],
      ] as const) {
        if (visible) await expect(file).toBeVisible()
        else await expect(file).toHaveCount(0)
      }
    }

    await drawer.locator('.list-drawer__header-close').click()
    await expect(drawer).toBeHidden()
    await toggle.click()
    await expect(image).toBeVisible()
    expect(requests).toHaveLength(5)
    expect(requests[4]).toContain(JSON.stringify(images))
  })
}

test('selects an upload in the list drawer and opens its document drawer', async ({ page }) => {
  await login({ page, user: editorTestUser })
  await page.goto('/admin/collections/partners/create')
  await page.locator('#field-name').fill('Draft parent')
  const upload = page.locator('#field-heroImage')
  await upload.locator('.upload__listToggler').click()
  const list = page.locator('.list-drawer.drawer--is-open')
  await list.locator('.list-header__create-new-button').click()
  const nested = page.locator('.doc-drawer.drawer--is-open')
  await expect(nested.locator('#field-alt')).toBeEditable()
  await nested.locator('.doc-drawer__header-close').click()
  await expect(nested).toBeHidden()
  const search = list.locator('#search-filter-input')
  await search.fill(firstImage.filename!)
  const row = list.getByRole('row').filter({ hasText: firstImage.filename! })
  await row.getByText(firstImage.filename!, { exact: true }).click()
  await expect(list).toBeHidden()
  await expect(upload).toContainText(firstImage.filename!)
  await expect(page.locator('#field-name')).toHaveValue('Draft parent')
})
