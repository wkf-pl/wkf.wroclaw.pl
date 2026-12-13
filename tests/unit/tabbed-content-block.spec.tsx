// @vitest-environment jsdom

import { resolveConfiguredBlocks } from '../helpers/resolve-configured-blocks'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ArrayField, Block, BlocksField, Field, GroupField } from 'payload'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { SectionGroupRenderer } from '@/app/(frontend)/_components/ContentLayoutRenderer'
import { TabbedContentFrame } from '@/app/(frontend)/_components/TabbedContentFrame'
import { TabbedContentBlock } from '@/blocks/TabbedContent'
import { createContentLayoutField } from '@/modules/content/layout-field'
import { walkContentLeafBlocks } from '@/modules/content/walk-content-leaf-blocks'
import { PageTemplateTabbedContentBlock } from '@/modules/page-templates/page-template-blocks'

import { readFrontendStyles } from '../helpers/frontend-styles'

function findNamedField(fields: Field[], name: string): Field | undefined {
  for (const field of fields) {
    if ('name' in field && field.name === name) return field
    if ('fields' in field && Array.isArray(field.fields)) {
      const nestedField = findNamedField(field.fields, name)
      if (nestedField) return nestedField
    }
  }
}

function getTabsField(block: Block = TabbedContentBlock): ArrayField {
  const tabsField = findNamedField(block.fields, 'tabs')
  if (!tabsField || tabsField.type !== 'array') throw new Error('Missing tabs field')
  return tabsField
}

function getBlocksField(fields: Field[]): BlocksField {
  const blocksField = findNamedField(fields, 'blocks')
  if (!blocksField || blocksField.type !== 'blocks') throw new Error('Missing tab blocks field')
  return blocksField
}

describe('tabbed content block', () => {
  it('uses a dedicated semantic block thumbnail', () => {
    expect(TabbedContentBlock.admin?.images?.thumbnail).toEqual({
      alt: 'Schematyczna ikona treści przełączanej zakładkami',
      url: '/assets/block-thumbnails/tabbed-content.png',
    })
  })

  it('defines two default tabs and keeps section groups out of template tabs', () => {
    const tabsField = getTabsField()
    const blockSlugs = resolveConfiguredBlocks(
      getBlocksField(getTabsField(PageTemplateTabbedContentBlock).fields),
    ).map((block) => block.slug)

    expect(tabsField).toMatchObject({
      defaultValue: [
        { blocks: [], label: 'Najbliższe' },
        { blocks: [], label: 'Kalendarz' },
      ],
      maxRows: 8,
      minRows: 2,
      required: true,
    })
    expect(blockSlugs).toContain('columnLayout')
    expect(blockSlugs).not.toContain('sectionGroup')
    expect(blockSlugs).not.toContain('tabs')
  })

  it('uses presented-link menus on both header sides and in the optional footer', () => {
    for (const fieldName of ['headerLeftItems', 'headerRightItems', 'footerItems']) {
      const menuField = findNamedField(TabbedContentBlock.fields, fieldName)
      if (!menuField || menuField.type !== 'array') {
        throw new Error(`Missing ${fieldName} menu field`)
      }

      expect(menuField.required).not.toBe(true)
      expect(findNamedField(menuField.fields, 'appearance')).toMatchObject({
        defaultValue: 'link',
        type: 'select',
      })
      expect(findNamedField(menuField.fields, 'iconName')).toMatchObject({ type: 'select' })
      expect(findNamedField(menuField.fields, 'targetType')).toMatchObject({ type: 'select' })
      expect(findNamedField(menuField.fields, 'targetType')).toMatchObject({
        options: expect.arrayContaining([expect.objectContaining({ value: 'siteContactEmail' })]),
      })
    }

    expect(findNamedField(TabbedContentBlock.fields, 'footerAlignment')).toMatchObject({
      defaultValue: 'center',
      options: [
        { label: 'Do lewej', value: 'start' },
        { label: 'Do środka', value: 'center' },
        { label: 'Do prawej', value: 'end' },
      ],
      required: true,
      type: 'select',
    })
  })

  it('uses a tabbed admin field with frame settings separate from tab contents', () => {
    const container = TabbedContentBlock.fields.find(
      (field): field is GroupField => field.type === 'group',
    )

    expect(container).toMatchObject({
      admin: {
        components: {
          Field: '/components/admin/TabbedLayoutField#TabbedContentTabsField',
        },
      },
      type: 'group',
    })
    expect(TabbedContentBlock.labels).toEqual({ plural: 'Zakładki', singular: 'Zakładki' })
    expect(container?.fields[0]).toMatchObject({
      fields: [
        {
          admin: { width: '100%' },
          label: 'Nazwa',
          name: 'name',
          type: 'text',
        },
      ],
      type: 'row',
    })
    const nameField = findNamedField(container?.fields ?? [], 'name')
    expect(nameField && 'required' in nameField ? nameField.required : undefined).not.toBe(true)
  })

  it('is available at the top level and exposes nested blocks to content processing', () => {
    const layoutField = createContentLayoutField('Treści')
    const availableBlockSlugs = resolveConfiguredBlocks(layoutField).map((block) => block.slug)
    const references = [
      ...walkContentLeafBlocks([
        {
          blockType: 'tabs',
          tabs: [
            {
              blocks: [
                { blockType: 'richText' },
                {
                  blockType: 'columnLayout',
                  columns: [{ blocks: [{ blockType: 'listing' }] }],
                },
              ],
            },
          ],
        },
      ]),
    ]

    expect(availableBlockSlugs).toContain('tabs')
    expect(references.map(({ block }) => block.blockType)).toEqual(['richText', 'listing'])
    expect(references.map(({ path }) => path)).toEqual([
      'layout.0.tabs.0.blocks.0',
      'layout.0.tabs.0.blocks.1.columns.0.blocks.0',
    ])
  })

  it('renders and exposes tab contents nested in a section group', async () => {
    const sectionGroup = {
      blockType: 'sectionGroup',
      sections: [
        {
          blocks: [
            {
              blockType: 'tabs',
              tabs: [
                {
                  blocks: [{ blockType: 'heading', heading: 'Treść pierwszej zakładki' }],
                  label: 'Pierwsza',
                },
                {
                  blocks: [{ blockType: 'heading', heading: 'Treść drugiej zakładki' }],
                  label: 'Druga',
                },
              ],
            },
          ],
        },
      ],
    }
    const references = [...walkContentLeafBlocks([sectionGroup])]
    const rendered = await SectionGroupRenderer({
      block: sectionGroup as never,
      document: {} as never,
      path: 'layout.0',
      pathname: '/test',
      searchParams: {},
    })
    const markup = renderToStaticMarkup(rendered)

    expect(references.map(({ block }) => block.blockType)).toEqual(['heading', 'heading'])
    expect(references.map(({ path }) => path)).toEqual([
      'layout.0.sections.0.blocks.0.tabs.0.blocks.0',
      'layout.0.sections.0.blocks.0.tabs.1.blocks.0',
    ])
    expect(markup).toContain('class="tabbedContent"')
    expect(markup).toContain('Treść pierwszej zakładki')
    expect(markup).toContain('Treść drugiej zakładki')
  })

  it('renders tabs nested in a column and follows the same path when walking content', async () => {
    const sectionGroup = {
      blockType: 'sectionGroup',
      sections: [
        {
          blocks: [
            {
              blockType: 'columnLayout',
              columns: [
                {
                  width: 6,
                  blocks: [
                    {
                      blockType: 'tabs',
                      tabs: [
                        {
                          label: 'Pierwsza',
                          blocks: [{ blockType: 'heading', heading: 'Nagłówek w kolumnie' }],
                        },
                        { label: 'Druga' },
                      ],
                    },
                  ],
                },
                { width: 6 },
              ],
            },
          ],
        },
      ],
    } as const
    const rendered = await SectionGroupRenderer({
      block: sectionGroup as never,
      document: {} as never,
      path: 'layout.0',
      pathname: '/test',
      searchParams: {},
    })

    expect(renderToStaticMarkup(rendered)).toContain('Nagłówek w kolumnie')
    expect([...walkContentLeafBlocks([sectionGroup])]).toMatchObject([
      {
        block: { blockType: 'heading' },
        path: 'layout.0.sections.0.blocks.0.columns.0.blocks.0.tabs.0.blocks.0',
      },
    ])
  })

  it('keeps the event-frame hierarchy and responsive menu layout in frontend styles', () => {
    const frontendStyles = readFrontendStyles()

    expect(frontendStyles).toContain(
      '.tabbedContentHeader {\n  display: grid;\n  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);',
    )
    expect(frontendStyles).toContain('.tabbedContentFooter--align-center')
    expect(frontendStyles).toContain(".tabbedContentTabs button[aria-selected='true']")
    expect(frontendStyles).toContain('@media (width <= 34rem)')
  })
})

describe('tabbed content frame', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
  })

  it('switches the visible panel and supports keyboard tab navigation', async () => {
    await act(async () => {
      root.render(
        createElement(TabbedContentFrame, {
          footer: createElement('a', { href: '/footer' }, 'Stopka'),
          footerAlignment: 'end',
          headerLeft: createElement('a', { href: '/left' }, 'Lewe menu'),
          headerRight: createElement('a', { href: '/right' }, 'Prawe menu'),
          tabs: [
            { content: createElement('p', null, 'Pierwsza treść'), id: 'first', label: 'Pierwszy' },
            { content: createElement('p', null, 'Druga treść'), id: 'second', label: 'Drugi' },
          ],
        }),
      )
    })

    const tabButtons = [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
    const panels = [...container.querySelectorAll<HTMLElement>('[role="tabpanel"]')]

    expect(tabButtons.map((button) => button.getAttribute('aria-selected'))).toEqual([
      'true',
      'false',
    ])
    expect(panels.map((panel) => panel.hidden)).toEqual([false, true])
    expect(container.querySelector('.tabbedContentFooter--align-end')).not.toBeNull()

    await act(async () => {
      tabButtons[0]?.dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight' }),
      )
    })

    expect(tabButtons.map((button) => button.getAttribute('aria-selected'))).toEqual([
      'false',
      'true',
    ])
    expect(panels.map((panel) => panel.hidden)).toEqual([true, false])
    expect(document.activeElement).toBe(tabButtons[1])
  })

  it('omits the footer when no footer menu resolves', async () => {
    await act(async () => {
      root.render(
        createElement(TabbedContentFrame, {
          footerAlignment: 'center',
          tabs: [{ content: createElement('p', null, 'Treść'), id: 'only', label: 'Tab' }],
        }),
      )
    })

    expect(container.querySelector('.tabbedContentFooter')).toBeNull()
  })
})
