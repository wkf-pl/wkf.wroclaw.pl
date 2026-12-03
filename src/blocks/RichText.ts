import { FixedToolbarFeature, lexicalEditor } from '@payloadcms/richtext-lexical'
import type { Block } from 'payload'

import { createContentPresentationFields } from '@/modules/content/content-presentation'
import { RichTextTypographyFeature } from '@/modules/content/rich-text-typography.feature'
import { richTextStyleOptions } from '@/modules/content/rich-text-typography'
import { createStyleField } from '@/modules/content/text-styles'

export const RichTextBlock: Block = {
  slug: 'richText',
  admin: {
    components: {
      Label: '/components/admin/ContentBlockLabel#RichTextBlockLabel',
    },
    disableBlockName: true,
    group: 'Treści',
    images: {
      thumbnail: {
        alt: 'Schematyczna ikona dokumentu z tekstem i piórem',
        url: '/assets/block-thumbnails/rich-text.png',
      },
    },
  },
  fields: [
    // Keep the field in the relational schema used to read pre-JSON block layouts.
    createStyleField({
      name: 'textStyle',
      admin: { hidden: true },
      defaultValue: 'default',
      options: richTextStyleOptions,
    }),
    ...createContentPresentationFields(),
    {
      name: 'content',
      type: 'richText',
      editor: lexicalEditor({
        features: ({ rootFeatures }) => [
          ...rootFeatures,
          FixedToolbarFeature(),
          RichTextTypographyFeature(),
        ],
      }),
      label: 'Treść',
      required: true,
    },
  ],
  interfaceName: 'RichTextBlock',
  labels: {
    plural: 'Bloki treści',
    singular: 'Treść',
  },
}
