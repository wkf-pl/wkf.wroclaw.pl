import type { Block, BlocksField } from 'payload'
import { sharedContentBlocks } from '@/blocks/contentLeafBlocks'

export function resolveConfiguredBlocks(field: BlocksField): Block[] {
  return (field.blockReferences ?? field.blocks).map((reference) => {
    if (typeof reference !== 'string') return reference
    const block = sharedContentBlocks.find((candidate) => candidate.slug === reference)
    if (!block) throw new Error(`Unregistered block reference: ${reference}`)
    return block
  })
}
