import { createTextStyleOptions } from './text-styles'

export const richTextStyleKey = 'textStyle'
export const richTextLineSpacingKey = 'lineSpacing'

export const richTextStyleOptions = createTextStyleOptions({
  basic: 'default',
  compact: 'note',
  basicFirst: true,
})

export const richTextLineSpacingOptions = [
  { label: 'Domyślna', value: 'default' },
  { label: 'Zwarta', value: 'compact' },
  { label: 'Luźna', value: 'relaxed' },
] as const

export function parseRichTextStyle(value: unknown): string {
  return richTextStyleOptions.find((option) => option.value === value)?.value ?? 'default'
}

export function parseRichTextLineSpacing(value: unknown): string {
  return richTextLineSpacingOptions.find((option) => option.value === value)?.value ?? 'default'
}
