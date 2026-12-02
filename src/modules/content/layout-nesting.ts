import { APIError, type FieldHook } from 'payload'

export const maximumContentLayoutDepth = 3

export const allowedChildLayouts = {
  columnLayout: ['tabs', 'sectionGroup'],
  sectionGroup: ['columnLayout', 'tabs'],
  tabs: ['columnLayout', 'sectionGroup'],
} as const

export type ContentLayoutSlug = keyof typeof allowedChildLayouts

export function getContentLayoutContainer(blockType: unknown) {
  switch (blockType) {
    case 'columnLayout':
    case 'infoColumns':
      return 'columns'
    case 'sectionGroup':
    case 'infoGroup':
      return 'sections'
    case 'tabs':
      return 'tabs'
  }
}

function isContentLayoutSlug(blockType: unknown): blockType is ContentLayoutSlug {
  return typeof blockType === 'string' && Object.hasOwn(allowedChildLayouts, blockType)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function validateLayout(value: unknown, depth: number, parent?: ContentLayoutSlug): void {
  if (!Array.isArray(value)) return

  for (const block of value) {
    if (!isRecord(block) || !isContentLayoutSlug(block.blockType)) continue

    if (depth > maximumContentLayoutDepth) {
      throw new APIError(
        `Można zagnieździć maksymalnie ${maximumContentLayoutDepth} bloki układu na jednej ścieżce.`,
        400,
      )
    }
    if (parent && !allowedChildLayouts[parent].some((slug) => slug === block.blockType)) {
      throw new APIError('Tego bloku układu nie można wstawić w tym miejscu.', 400)
    }

    const container = getContentLayoutContainer(block.blockType)
    const rows = container && block[container]
    if (!Array.isArray(rows)) continue

    for (const row of rows) {
      if (isRecord(row)) validateLayout(row.blocks, depth + 1, block.blockType)
    }
  }
}

export const enforceContentLayoutNesting: FieldHook = ({ value }) => {
  validateLayout(value, 1)
  return value
}
