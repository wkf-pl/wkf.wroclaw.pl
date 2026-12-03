import { sql } from '@payloadcms/db-postgres'
import sharp from 'sharp'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { Media, Page, User } from '@/payload-types'

import { createLexicalDocument } from '../helpers/lexical-document'
import { createIntegrationAuthor, deleteIntegrationAuthor } from '../helpers/integration-author'

const pageSlug = 'integration-content-composition'
const invalidPageSlug = 'integration-content-composition-pdf'
const nestedPageSlug = 'integration-content-composition-nesting'
const versionedPageSlug = 'integration-content-composition-versions'
const imageFilename = 'integration-content-surface.png'
const imageAlt = 'Decorative integration surface'
const pdfAlt = 'Integration PDF'
const pdfFilename = 'integration-content-surface.pdf'
const testPDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\nxref\n0 1\n0000000000 65535 f\n%%EOF\n',
)

let payload: Payload
let author: User
let image: Media
let pdf: Media
let page: Page | undefined

function richText(text: string, textStyle = 'lead', lineSpacing?: 'compact' | 'relaxed') {
  return {
    blockType: 'richText' as const,
    content: {
      root: {
        children: [
          {
            ...(lineSpacing ? { $: { lineSpacing } } : {}),
            children: [
              {
                $: { textStyle },
                detail: 0,
                format: 0,
                mode: 'normal',
                style: '',
                text,
                type: 'text',
                version: 1,
              },
            ],
            direction: null,
            format: '' as const,
            indent: 0,
            textFormat: 0,
            textStyle: '',
            type: 'paragraph' as const,
            version: 1,
          },
        ],
        direction: 'ltr' as const,
        format: '' as const,
        indent: 0,
        type: 'root' as const,
        version: 1,
      },
    },
  }
}

function columnLayout<Block>(...blocks: Block[]) {
  return {
    blockType: 'columnLayout' as const,
    columnSeparators: 'none' as const,
    columns: [{ width: 6, blocks }, { width: 6 }],
    verticalAlignment: 'start' as const,
  }
}

function sectionGroup<Block>(...blocks: Block[]) {
  return { blockType: 'sectionGroup' as const, sections: [{ blocks }] }
}

function tabbedContent<Block>(...blocks: Block[]) {
  return {
    blockType: 'tabs' as const,
    footerAlignment: 'center' as const,
    tabs: [{ label: 'Pierwsza', blocks }, { label: 'Druga' }],
  }
}

async function cleanup(): Promise<void> {
  if (!payload) return
  await payload.delete({
    collection: 'pages',
    overrideAccess: true,
    where: { slug: { in: [pageSlug, invalidPageSlug, nestedPageSlug, versionedPageSlug] } },
  })
  await payload.delete({
    collection: 'media',
    overrideAccess: true,
    where: { alt: { in: [imageAlt, pdfAlt] } },
  })
}

beforeAll(async () => {
  payload = await getPayload({ config })
  await cleanup()
  author = await createIntegrationAuthor(payload, 'content-composition')

  const imageData = await sharp({
    create: { background: '#f7f5ef', channels: 4, height: 32, width: 64 },
  })
    .png()
    .toBuffer()

  image = await payload.create({
    collection: 'media',
    data: { alt: imageAlt },
    file: {
      data: imageData,
      mimetype: 'image/png',
      name: imageFilename,
      size: imageData.length,
    },
    overrideAccess: true,
  })
  pdf = await payload.create({
    collection: 'media',
    data: { alt: pdfAlt },
    file: {
      data: testPDF,
      mimetype: 'application/pdf',
      name: pdfFilename,
      size: testPDF.length,
    },
    overrideAccess: true,
  })
})

afterAll(async () => {
  await cleanup()
  await deleteIntegrationAuthor(payload, author)
})

describe('content composition integration', () => {
  it('round-trips new and existing layout placements through published content and versions', async () => {
    const layout = [
      columnLayout(tabbedContent(sectionGroup(richText('Grupa w zakładce w kolumnie')))),
      columnLayout(tabbedContent(columnLayout(richText('Ponowny układ kolumnowy')))),
      columnLayout(sectionGroup(richText('Grupa w kolumnie'))),
      tabbedContent(sectionGroup(richText('Grupa w zakładce'))),
      tabbedContent(columnLayout(tabbedContent(richText('Ponowne zakładki')))),
      sectionGroup(tabbedContent(columnLayout(richText('Dotychczasowe zagnieżdżenie')))),
    ] satisfies Page['layout']
    const nestedPage = await payload.create({
      collection: 'pages',
      data: {
        _status: 'published',
        author: author.id,
        layout,
        slug: nestedPageSlug,
        title: 'Zagnieżdżenia układów',
      },
    })

    const restored = await payload.findByID({ collection: 'pages', id: nestedPage.id, depth: 0 })
    expect(restored.layout).toMatchObject(layout)
    const versions = await payload.findVersions({
      collection: 'pages',
      depth: 0,
      where: { parent: { equals: nestedPage.id } },
    })
    expect(versions.docs[0]?.version.layout).toMatchObject(layout)

    const publishedColumn = await payload.db.drizzle.execute(sql`
      SELECT layout #>> '{1,columns,0,blocks,0,tabs,0,blocks,0,blockType}' AS block_type
      FROM pages WHERE id = ${nestedPage.id}
    `)
    const versionColumn = await payload.db.drizzle.execute(sql`
      SELECT version_layout #>> '{1,columns,0,blocks,0,tabs,0,blocks,0,blockType}' AS block_type
      FROM _pages_v WHERE id = ${versions.docs[0]?.id}
    `)
    expect(publishedColumn.rows).toEqual([{ block_type: 'columnLayout' }])
    expect(versionColumn.rows).toEqual([{ block_type: 'columnLayout' }])

    const invalidLayout = [
      columnLayout(tabbedContent(sectionGroup(tabbedContent(richText('Czwarty układ'))))),
    ]
    for (const draft of [false, true]) {
      await expect(
        payload.update({
          collection: 'pages',
          id: nestedPage.id,
          draft,
          data: { layout: invalidLayout as unknown as Page['layout'] },
        }),
      ).rejects.toMatchObject({
        status: 400,
        message: 'Można zagnieździć maksymalnie 3 bloki układu na jednej ścieżce.',
      })
    }
  })

  it('restores removed nested blocks and media from an older version independently of an autosave', async () => {
    const originalLayout = [
      columnLayout(
        tabbedContent(
          sectionGroup({
            ...richText('Historical text'),
            surface: 'image' as const,
            surfaceImage: image.id,
          }),
        ),
      ),
      richText('Second block'),
    ] satisfies Page['layout']
    const original = await payload.create({
      collection: 'pages',
      depth: 0,
      data: {
        _status: 'published',
        author: author.id,
        layout: originalLayout,
        slug: versionedPageSlug,
        title: 'Versioned layout',
      },
    })
    const versions = await payload.findVersions({
      collection: 'pages',
      depth: 0,
      where: { parent: { equals: original.id } },
      sort: '-id',
      limit: 1,
    })
    const snapshot = versions.docs[0]!
    const reordered = [...original.layout].reverse()
    await payload.update({
      collection: 'pages',
      id: original.id,
      depth: 0,
      data: { layout: reordered, _status: 'published' },
    })
    await payload.update({
      collection: 'pages',
      id: original.id,
      depth: 0,
      draft: true,
      autosave: true,
      data: { layout: [reordered[0]] },
    })
    const read = (draft: boolean) =>
      payload.findByID({ collection: 'pages', id: original.id, depth: 0, draft })
    expect((await read(false)).layout).toEqual(reordered)
    expect((await read(true)).layout).toEqual([reordered[0]])
    const historical = await payload.findVersionByID({
      collection: 'pages',
      id: snapshot.id,
      depth: 0,
    })
    expect(historical.version.layout).toEqual(original.layout)
    const restored = await payload.restoreVersion({
      collection: 'pages',
      id: snapshot.id,
      depth: 0,
    })
    expect(restored.layout).toEqual(original.layout)
    expect((await read(false)).layout).toEqual(original.layout)
  })

  it('saves and versions text blocks and rich content typography', async () => {
    const styles = ['plain', 'lead', 'compact', 'badge', 'emphasizedBadge'] as const
    const created = await payload.create({
      collection: 'pages',
      data: {
        _status: 'draft',
        author: author.id,
        slug: invalidPageSlug,
        title: 'Text style persistence',
        layout: [
          ...styles.map((style) => ({
            blockType: 'fieldRowText' as const,
            style,
            text: createLexicalDocument(style),
          })),
          richText('Content label', 'badge'),
          richText('Emphasized content label', 'emphasizedBadge', 'relaxed'),
          {
            blockType: 'columnLayout',
            verticalAlignment: 'start',
            columnSeparators: 'none',
            columns: [
              {
                width: 6,
                blocks: [
                  {
                    blockType: 'fieldRowText',
                    style: 'compact',
                    text: createLexicalDocument('Column text'),
                  },
                ],
              },
              { width: 6, blocks: [richText('Second column')] },
            ],
          },
        ],
      },
      overrideAccess: true,
    })
    const restored = await payload.findByID({
      collection: 'pages',
      id: created.id,
      overrideAccess: true,
    })
    expect(
      restored.layout.slice(0, 5).map((block) => block.blockType === 'fieldRowText' && block.style),
    ).toEqual(styles)
    expect(
      restored.layout.slice(5, 7).map((block) => block.blockType === 'richText' && block.content),
    ).toEqual([
      richText('Content label', 'badge').content,
      richText('Emphasized content label', 'emphasizedBadge', 'relaxed').content,
    ])
    expect(restored.layout[7]).toMatchObject({
      columns: [{ blocks: [{ blockType: 'fieldRowText', style: 'compact' }] }, {}],
    })
    const versions = await payload.findVersions({
      collection: 'pages',
      where: { parent: { equals: created.id } },
      overrideAccess: true,
    })
    expect(versions.docs[0]?.version.layout).toEqual(restored.layout)
    await payload.delete({ collection: 'pages', id: created.id, overrideAccess: true })
  })

  it('saves, expands and versions section surfaces and nested general blocks', async () => {
    page = await payload.create({
      collection: 'pages',
      data: {
        _status: 'published',
        author: author.id,
        layout: [
          {
            blockType: 'sectionGroup',
            emptyChildBehavior: 'hideGroup',
            frame: 'outline',
            sections: [
              {
                blocks: [
                  {
                    blockType: 'heading',
                    heading: 'Obrazowa sekcja',
                    headingIconName: 'image',
                    headingLevel: 'h2',
                    iconInverted: true,
                  },
                  {
                    blockType: 'columnLayout',
                    columnSeparators: 'between',
                    columns: [
                      {
                        blocks: [
                          {
                            blockType: 'heading',
                            heading: 'Lewa kolumna',
                            headingLevel: 'h3',
                          },
                          {
                            ...richText('Lewa kolumna'),
                            frame: 'outline',
                            surface: 'inverse' as const,
                          },
                        ],
                        frame: 'outline',
                        surface: 'default',
                        width: 7,
                      },
                      { blocks: [richText('Prawa kolumna')], surface: 'subtle', width: 5 },
                    ],
                    surface: 'transparent',
                    verticalAlignment: 'center',
                  },
                  {
                    blockType: 'tabs',
                    tabs: [
                      { blocks: [richText('Pierwsza zakładka')], label: 'Pierwsza' },
                      { blocks: [richText('Druga zakładka')], label: 'Druga' },
                    ],
                  },
                ],
                surface: 'image',
                surfaceHorizontalPosition: 'right',
                surfaceImage: image.id,
                surfaceVerticalPosition: 'bottom',
              },
            ],
            surface: 'default',
          },
        ],
        slug: pageSlug,
        title: 'Integration content composition',
      },
      depth: 2,
      overrideAccess: true,
    })

    const restored = await payload.findByID({
      collection: 'pages',
      depth: 2,
      id: page.id,
      overrideAccess: true,
    })
    const sectionGroup = restored.layout[0]
    expect(sectionGroup?.blockType).toBe('sectionGroup')
    if (sectionGroup?.blockType !== 'sectionGroup') throw new Error('Missing section group')

    expect(sectionGroup).toMatchObject({
      emptyChildBehavior: 'hideGroup',
      frame: 'outline',
      surface: 'default',
    })

    expect(sectionGroup.sections[0]).toMatchObject({
      surface: 'image',
      surfaceHorizontalPosition: 'right',
      surfaceVerticalPosition: 'bottom',
      surfaceImage: { id: image.id, mimeType: 'image/webp' },
    })
    expect(sectionGroup.sections[0]?.blocks[0]).toMatchObject({
      blockType: 'heading',
      heading: 'Obrazowa sekcja',
      headingIconName: 'image',
      headingLevel: 'h2',
      iconInverted: true,
    })
    const columnLayout = sectionGroup.sections[0]?.blocks[1]
    expect(columnLayout).toMatchObject({
      blockType: 'columnLayout',
      columnSeparators: 'between',
      surface: 'transparent',
      verticalAlignment: 'center',
    })
    if (columnLayout?.blockType !== 'columnLayout') throw new Error('Missing column layout')
    expect(columnLayout.columns[0]).toMatchObject({
      frame: 'outline',
      surface: 'default',
    })
    const firstColumn = columnLayout.columns[0]
    if (!firstColumn) throw new Error('Missing first column')
    expect(firstColumn.blocks?.[0]).toMatchObject({
      blockType: 'heading',
      heading: 'Lewa kolumna',
      headingLevel: 'h3',
    })
    expect(firstColumn.blocks?.[1]).toMatchObject({
      blockType: 'richText',
      frame: 'outline',
      surface: 'inverse',
    })
    const tabbedContent = sectionGroup.sections[0]?.blocks[2]
    expect(tabbedContent).toMatchObject({
      blockType: 'tabs',
      tabs: [
        { label: 'Pierwsza', blocks: [{ blockType: 'richText' }] },
        { label: 'Druga', blocks: [{ blockType: 'richText' }] },
      ],
    })

    const versions = await payload.findVersions({
      collection: 'pages',
      depth: 2,
      limit: 10,
      overrideAccess: true,
      where: { parent: { equals: page.id } },
    })
    expect(versions.docs[0]?.version.layout[0]).toMatchObject({
      blockType: 'sectionGroup',
      emptyChildBehavior: 'hideGroup',
    })
  })

  it('rejects a document used as a surface image through Local API', async () => {
    await expect(
      payload.create({
        collection: 'pages',
        data: {
          _status: 'draft',
          author: author.id,
          layout: [
            {
              blockType: 'sectionGroup',
              frame: 'outline',
              sections: [
                {
                  blocks: [richText('Nieprawidłowe tło')],
                  surface: 'image',
                  surfaceHorizontalPosition: 'center',
                  surfaceImage: pdf.id,
                  surfaceVerticalPosition: 'middle',
                },
              ],
              surface: 'default',
            },
          ],
          slug: invalidPageSlug,
          title: 'Invalid content surface',
        },
        draft: true,
        overrideAccess: true,
      }),
    ).rejects.toMatchObject({ status: 400 })
  })
})
