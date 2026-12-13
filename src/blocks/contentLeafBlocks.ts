import type { Block, BlocksField, BlockSlug } from 'payload'

import { ContentCalendarBlock } from './ContentCalendar'
import { ListingBlock } from './Listing'
import { AttachmentsBlock, MediaGalleryBlock } from './MediaListing'
import { FieldRowTextBlock } from './Text'
import { RichTextBlock } from './RichText'
import { ActionLinksBlock } from './ActionLinks'
import { CardBlock } from './Card'
import { HeadingBlock } from './Heading'
import { SpacerBlock } from './Spacer'

export const contentLeafBlocks: Block[] = [
  RichTextBlock,
  FieldRowTextBlock,
  HeadingBlock,
  ActionLinksBlock,
  CardBlock,
  ListingBlock,
  ContentCalendarBlock,
  MediaGalleryBlock,
  AttachmentsBlock,
  SpacerBlock,
]

// Object identity preserves local variants even when two schemas have the same slug.
const sharedBlockSlugs = new Map<Block, BlockSlug>([
  [RichTextBlock, 'richText'],
  [FieldRowTextBlock, 'fieldRowText'],
  [HeadingBlock, 'heading'],
  [CardBlock, 'card'],
  [ContentCalendarBlock, 'contentCalendar'],
  [MediaGalleryBlock, 'mediaGallery'],
  [AttachmentsBlock, 'attachments'],
  [SpacerBlock, 'spacer'],
])

export const sharedContentBlocks = [...sharedBlockSlugs.keys()]

export function referenceSharedBlocks(
  blocks: Block[],
): Pick<BlocksField, 'blocks' | 'blockReferences'> {
  return {
    blocks: [],
    blockReferences: blocks.map((block) => sharedBlockSlugs.get(block) ?? block),
  }
}
