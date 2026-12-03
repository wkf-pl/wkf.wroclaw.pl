import { createServerFeature } from '@payloadcms/richtext-lexical'

export const RichTextTypographyFeature = createServerFeature({
  key: 'richTextTypography',
  feature: {
    ClientFeature: '/components/admin/RichTextTypography#RichTextTypographyClient',
  },
})
