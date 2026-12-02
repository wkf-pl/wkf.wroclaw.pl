import type { Validate } from 'payload'

import { asRecord, isBinding } from './parameters'

export function relationshipID(value: unknown): number | undefined {
  const resolved = asRecord(value)?.id ?? value
  return typeof resolved === 'number' && Number.isSafeInteger(resolved) && resolved > 0
    ? resolved
    : undefined
}

export const validateLiveDataBindings: Validate = async (
  value,
  { req, siblingData, data, collectionSlug },
) => {
  if (
    !req?.payload ||
    req.query?.draft === 'true' ||
    req.query?.draft === true ||
    asRecord(data)?._status === 'draft'
  )
    return true
  const sourceID = relationshipID(asRecord(siblingData)?.source)
  if (!sourceID || !Array.isArray(value)) return 'Wybierz źródło danych i uzupełnij jego parametry.'
  const source = await req.payload.findByID({
    collection: 'live-data-sources',
    id: sourceID,
    depth: 0,
    disableErrors: true,
    overrideAccess: true,
    req,
  })
  const integrationID = relationshipID(source?.integration)
  const integration = integrationID
    ? await req.payload.findByID({
        collection: 'live-data-integrations',
        id: integrationID,
        depth: 0,
        disableErrors: true,
        overrideAccess: true,
        req,
      })
    : undefined
  if (!source?.active || !integration?.active) return 'Wybierz aktywne źródło danych.'
  const usedKeys = new Set<string>()
  const entries: unknown[] = value
  for (const binding of entries) {
    const key = asRecord(binding)?.key
    const parameter = integration.parameters?.find((entry) => entry.key === key)
    if (
      !parameter ||
      usedKeys.has(parameter.key) ||
      !source.parameters?.some((entry) => entry.key === key) ||
      !isBinding(parameter, binding)
    ) {
      return 'Ustaw poprawne wartości parametrów źródła.'
    }
    const collection = collectionSlug
    const templateKey = asRecord(data)?.templateKey
    const currentCollection =
      collection === 'page-templates'
        ? templateKey === 'event-detail'
          ? 'events'
          : undefined
        : collection
    if (binding.mode === 'current' && currentCollection !== parameter.collection) {
      return 'Bieżący dokument nie pasuje do kolekcji parametru.'
    }
    if (binding.mode === 'record' && binding.record) {
      const record = await req.payload.findByID({
        collection: binding.record.relationTo,
        id: binding.record.value,
        depth: 0,
        draft: false,
        disableErrors: true,
        overrideAccess: false,
        req,
        select: { _status: true },
      })
      if (record?._status !== 'published') return 'Wybierz dostępny dokument parametru.'
    }
    usedKeys.add(parameter.key)
  }
  for (const requestParameter of source.parameters ?? []) {
    const parameter = integration.parameters?.find((entry) => entry.key === requestParameter.key)
    if (
      !parameter ||
      ((requestParameter.required || requestParameter.placement === 'path') &&
        !usedKeys.has(parameter.key) &&
        parameter.defaultValue == null)
    ) {
      return 'Uzupełnij wymagane parametry źródła.'
    }
  }
  return true
}
