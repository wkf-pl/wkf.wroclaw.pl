import { flattenAllFields, type Block, type Field, type Payload } from 'payload'

import snapshot from './20261130_block_layout_schema.json' with { type: 'json' }

// The conversion has to read the schema that existed at the cutover, even
// when a subsequent Payload config adds or removes a collection or field.
// The snapshot stores the pre-cutover schema fields with shared subtrees
// referenced by index. The adapter only uses this facade for reading.
export function frozenBlockLayoutPayload(payload: Payload): Payload {
  const nodes: Record<string, unknown>[] = []
  for (const entry of snapshot.nodes) {
    const node: Record<string, unknown> = { ...entry }
    for (const childKey of ['fields', 'tabs', 'blocks', 'blockReferences']) {
      const children: unknown = node[childKey]
      if (Array.isArray(children)) {
        node[childKey] = children.map((index: number | string) =>
          typeof index === 'string' ? index : nodes[index],
        )
      }
    }
    nodes.push(node)
  }
  const decodeFields = (indices: number[]) => indices.map((index) => nodes[index]) as Field[]
  const collections = snapshot.collections.map((collection) => {
    const fields = decodeFields(collection.fields)
    return { ...collection, fields, flattenedFields: flattenAllFields({ fields }) }
  }) as unknown as Payload['config']['collections']
  const globals = snapshot.globals.map((global) => {
    const fields = decodeFields(global.fields)
    return { ...global, fields, flattenedFields: flattenAllFields({ fields }) }
  }) as unknown as Payload['config']['globals']
  const blocks = snapshot.blocks.map((index) => {
    const block = nodes[index] as unknown as Block
    return { ...block, flattenedFields: flattenAllFields({ fields: block.fields }) }
  })
  const frozen: Payload = Object.create(payload) as Payload
  frozen.config = { ...payload.config, collections, globals, blocks, localization: false }
  frozen.collections = Object.fromEntries(
    collections.map((collection) => [
      collection.slug,
      {
        config: collection,
        ...(collection.fields.find((field) => 'name' in field && field.name === 'id')?.type ===
        'number'
          ? { customIDType: 'number' }
          : {}),
      },
    ]),
  ) as Payload['collections']
  frozen.globals = { ...payload.globals, config: globals }
  // This facade exposes only the block slugs that existed in the historical snapshot.
  frozen.blocks = Object.fromEntries(
    blocks.map((block) => [block.slug, block]),
  ) as Payload['blocks']
  return frozen
}
