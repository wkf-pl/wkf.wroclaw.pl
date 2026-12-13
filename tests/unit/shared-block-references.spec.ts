import { describe, expect, it, vi } from 'vitest'
import { genImportMapIterateFields } from 'payload'
import config from '@/payload.config'

import { createContentLayoutField } from '@/modules/content/layout-field'
import { createPageTemplateRegionField } from '@/modules/page-templates/page-template-blocks'

describe('shared block references', () => {
  it('references the same eight blocks in content and templates while retaining their local variants', () => {
    const content = createContentLayoutField('Content')
    const template = createPageTemplateRegionField('content', 'Content')
    const shared = [
      'richText',
      'fieldRowText',
      'heading',
      'card',
      'contentCalendar',
      'mediaGallery',
      'attachments',
      'spacer',
    ]
    for (const field of [content, template]) {
      expect(field.blocks).toEqual([])
      expect(field.blockReferences?.filter((reference) => typeof reference === 'string')).toEqual(
        shared,
      )
    }
    for (const slug of ['listing', 'actionLinks']) {
      const contentBlock = content.blockReferences?.find(
        (block) => typeof block !== 'string' && block.slug === slug,
      )
      const templateBlock = template.blockReferences?.find(
        (block) => typeof block !== 'string' && block.slug === slug,
      )
      expect(contentBlock).toBeDefined()
      expect(templateBlock).toBeDefined()
      expect(contentBlock).not.toBe(templateBlock)
    }
  })
  it('registers admin components of inline blocks next to shared references', async () => {
    const addToImportMap = vi.fn()
    genImportMapIterateFields({
      config: await config,
      fields: [
        {
          name: 'layout',
          type: 'blocks',
          blocks: [],
          blockReferences: [
            'heading',
            {
              slug: 'localVariant',
              fields: [],
              admin: { components: { Label: '/components/LocalBlockLabel' } },
            },
          ],
        },
      ],
      addToImportMap,
      baseDir: process.cwd(),
      importMap: {},
      imports: {},
    })
    expect(addToImportMap).toHaveBeenCalledWith('/components/LocalBlockLabel')
  })
})
