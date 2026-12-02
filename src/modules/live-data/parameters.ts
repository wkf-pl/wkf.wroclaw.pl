export const recordCollections = ['events', 'locations'] as const
export type RecordCollection = (typeof recordCollections)[number]
export type Scalar = string | number | boolean

export type Parameter = {
  key: string
  label: string
  type: 'text' | 'integer' | 'date' | 'boolean'
  origin: 'record' | 'block' | 'override'
  collection?: RecordCollection | null
  defaultValue?: unknown
  options?: unknown
}
export type RequestParameter = {
  key: string
  name: string
  placement: 'path' | 'query'
  required?: boolean | null
}
export type Binding = {
  key: string
  mode: 'current' | 'record' | 'literal'
  record?: { relationTo: RecordCollection; value: number }
  value?: Scalar
}

export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

export function isParameterKey(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[a-zA-Z][a-zA-Z0-9_-]{0,62}$/.test(value) &&
    !['constructor', 'prototype'].includes(value)
  )
}

export function isRecordCollection(value: unknown): value is RecordCollection {
  return recordCollections.some((collection) => collection === value)
}

export function isScalar(value: unknown): value is Scalar {
  return (
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  )
}

export function isParameterValue(parameter: Parameter, value: unknown): value is Scalar {
  if (!isScalar(value)) return false
  if (Array.isArray(parameter.options) && !parameter.options.includes(value)) return false
  switch (parameter.type) {
    case 'text':
      return typeof value === 'string' && value.trim().length > 0 && value.length <= 256
    case 'integer':
      return typeof value === 'number' && Number.isSafeInteger(value)
    case 'boolean':
      return typeof value === 'boolean'
    case 'date': {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
      const time = Date.parse(value)
      return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
    }
  }
}

export function isBinding(parameter: Parameter, value: unknown): value is Binding {
  const binding = asRecord(value)
  if (!binding || binding.key !== parameter.key) return false
  const validOverride =
    parameter.origin === 'override' && isParameterValue(parameter, binding.value)
  const validRecordValue = binding.value === undefined || validOverride
  switch (binding.mode) {
    case 'current':
      return parameter.origin !== 'block' && !binding.record && validRecordValue
    case 'record': {
      if (binding.record === undefined && validOverride) return true
      const record = asRecord(binding.record)
      return (
        parameter.origin !== 'block' &&
        validRecordValue &&
        record?.relationTo === parameter.collection &&
        typeof record?.value === 'number' &&
        Number.isSafeInteger(record.value) &&
        record.value > 0 &&
        record.value <= 2147483647
      )
    }
    case 'literal':
      return (
        parameter.origin !== 'record' &&
        !binding.record &&
        isParameterValue(parameter, binding.value)
      )
    default:
      return false
  }
}

export async function resolveParameters({
  bindings,
  integration,
  parameters,
  readValue,
  requestParameters,
}: {
  bindings: unknown
  integration: string
  parameters: Parameter[]
  readValue: (collection: RecordCollection, id?: number) => Promise<unknown>
  requestParameters: RequestParameter[]
}): Promise<Map<string, Scalar> | undefined> {
  const entries: unknown[] = Array.isArray(bindings) ? bindings : []
  const result = new Map<string, Scalar>()
  for (const requestParameter of requestParameters) {
    const parameter = parameters.find(({ key }) => key === requestParameter.key)
    if (!parameter) return
    const binding = entries.find((entry) => asRecord(entry)?.key === parameter.key)
    if (binding !== undefined && !isBinding(parameter, binding)) return
    let value: unknown = binding?.value
    if (
      value === undefined &&
      parameter.collection &&
      (binding?.mode === 'current' || binding?.mode === 'record')
    ) {
      const documentData = asRecord(await readValue(parameter.collection, binding.record?.value))
      value = asRecord(documentData?.[integration])?.[parameter.key]
    }
    value ??= parameter.defaultValue
    if (value === undefined || value === null) {
      if (requestParameter.required || requestParameter.placement === 'path') return
      continue
    }
    if (!isParameterValue(parameter, value)) return
    result.set(parameter.key, value)
  }
  return result
}
