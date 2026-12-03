import {
  BoldFeature,
  FixedToolbarFeature,
  InlineToolbarFeature,
  lexicalEditor,
  ParagraphFeature,
  TextStateFeature,
} from '@payloadcms/richtext-lexical'

export const homepageHeroEmphasis = { key: 'heroEmphasis', value: 'gold' } as const

const homepageHeroEmphasisFeature = TextStateFeature({
  state: {
    [homepageHeroEmphasis.key]: {
      [homepageHeroEmphasis.value]: {
        css: { color: 'var(--wkf-hero-emphasis-color)' },
        label: 'Złote wyróżnienie',
      },
    },
  },
})

export const homepageTitleEditor = lexicalEditor({
  features: () => [
    ParagraphFeature(),
    BoldFeature(),
    homepageHeroEmphasisFeature,
    FixedToolbarFeature(),
    InlineToolbarFeature(),
  ],
})

export const homepageHeroContentEditor = lexicalEditor({
  features: ({ rootFeatures }) => [
    ...rootFeatures.filter(({ key }) => key !== 'italic'),
    homepageHeroEmphasisFeature,
  ],
})

export const defaultHomepageHeroTitle = {
  root: {
    children: [
      {
        children: [
          {
            detail: 0,
            format: 0,
            mode: 'normal',
            style: '',
            text: 'Witaj w klubie',
            type: 'text' as const,
            version: 1,
          },
          {
            type: 'linebreak' as const,
            version: 1,
          },
          {
            detail: 0,
            format: 0,
            mode: 'normal',
            style: '',
            text: 'ludzi z ',
            type: 'text' as const,
            version: 1,
          },
          {
            detail: 0,
            format: 2,
            mode: 'normal',
            style: '',
            text: 'wyobraźnią',
            type: 'text' as const,
            version: 1,
          },
        ],
        direction: 'ltr' as const,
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
}
