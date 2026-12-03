import { formatSlug } from '@/modules/content/slug'

export const maximumTags = 100
const maximumTagNameLength = 200
export const maximumTagBatchInputLength = maximumTags * (maximumTagNameLength + 2)

export function normalizeTagName(name: string): string {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pl')
}

export function validateTagName(name: string): string | undefined {
  if (name.length > maximumTagNameLength) return 'Nazwa tagu może mieć najwyżej 200 znaków.'
  if (!formatSlug(name)) return 'Z tej nazwy nie można utworzyć adresu tagu.'
}
