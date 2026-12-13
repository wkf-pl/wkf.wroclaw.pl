import type { Block, BlocksField } from 'payload'

import {
  createColumnLayoutBlock,
  createSectionGroupBlock,
  createTabbedContentBlock,
  contentLeafBlocks,
  referenceSharedBlocks,
} from '@/blocks'

import {
  allowedChildLayouts,
  enforceContentLayoutNesting,
  maximumContentLayoutDepth,
  type ContentLayoutSlug,
} from './layout-nesting'

const layoutBlockFactories = {
  columnLayout: { create: createColumnLayoutBlock, interfaceName: 'ColumnLayoutBlock' },
  sectionGroup: { create: createSectionGroupBlock, interfaceName: 'SectionGroupBlock' },
  tabs: { create: createTabbedContentBlock, interfaceName: 'TabbedContentBlock' },
}

function createLayoutBlock(slug: ContentLayoutSlug, depth: number): Block {
  const { create, interfaceName } = layoutBlockFactories[slug]
  const canNestLayouts = depth < maximumContentLayoutDepth
  const block = create({
    interfaceName: depth === 1 ? interfaceName : `${interfaceName}Level${depth}`,
    layoutBlocks: canNestLayouts
      ? allowedChildLayouts[slug].map((child) => createLayoutBlock(child, depth + 1))
      : [],
  })
  if (!canNestLayouts) {
    // The deepest variants have the same SQL fields as their outer variants.
    // All of their child block types are already registered at the top level.
    block.custom = { ...block.custom, reuseAncestorBlockTable: true }
  }
  return block
}

const contentLayoutBlocks = (Object.keys(layoutBlockFactories) as ContentLayoutSlug[]).map((slug) =>
  createLayoutBlock(slug, 1),
)

const emptyRichTextDocument = {
  root: {
    children: [
      {
        children: [],
        direction: null,
        format: '',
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

export function createContentLayoutField(label: string): BlocksField {
  return {
    name: 'layout',
    type: 'blocks',
    admin: {
      initCollapsed: false,
    },
    ...referenceSharedBlocks([...contentLeafBlocks, ...contentLayoutBlocks]),
    hooks: { beforeChange: [enforceContentLayoutNesting] },
    defaultValue: [
      {
        blockType: 'richText',
        content: emptyRichTextDocument,
      },
    ],
    label,
    labels: {
      plural: 'Bloki treści',
      singular: 'blok treści',
    },
    minRows: 1,
    required: true,
  }
}
