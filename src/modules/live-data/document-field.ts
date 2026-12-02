import { APIError, type FieldHook, type Field, type JSONField } from 'payload'

import { asRecord, isParameterKey, isParameterValue, type RecordCollection } from './parameters'

function createIntegrationDataField(collection: RecordCollection): JSONField {
  return {
    name: 'integrationData',
    label: 'Dane integracji',
    type: 'json',
    admin: { hidden: true },
    access: { read: ({ req }) => Boolean(req.user) || req.context?.liveDataRead === true },
    hooks: {
      beforeChange: [
        async ({ value, originalDoc, req }) => {
          if (value === undefined || value === null) return value
          const entries = asRecord(value)
          if (!entries || Object.keys(entries).length > 32)
            throw new APIError('Nieprawidłowe dane integracji.', 400)
          if (!Object.keys(entries).length) return value
          const previous = asRecord(originalDoc?.integrationData)
          const integrations = await req.payload.find({
            collection: 'live-data-integrations',
            depth: 0,
            pagination: false,
            where: { key: { in: Object.keys(entries) } },
            req,
            overrideAccess: true,
          })
          for (const [key, values] of Object.entries(entries)) {
            const integration = integrations.docs.find((entry) => entry.key === key)
            const fields = asRecord(values)
            const oldFields = asRecord(previous?.[key])
            if (!fields || (!integration?.active && !oldFields))
              throw new APIError('Nieprawidłowa integracja.', 400)
            for (const [parameterKey, parameterValue] of Object.entries(fields)) {
              if (
                oldFields &&
                Object.hasOwn(oldFields, parameterKey) &&
                oldFields[parameterKey] === parameterValue
              )
                continue
              const parameter =
                integration?.active &&
                integration.parameters?.find(
                  (entry) =>
                    entry.key === parameterKey &&
                    entry.collection === collection &&
                    entry.origin !== 'block',
                )
              if (!parameter || !isParameterValue(parameter, parameterValue))
                throw new APIError('Nieprawidłowa wartość parametru integracji.', 400)
            }
          }
          return value
        },
      ],
    },
  }
}

export function createIntegrationFields(collection: RecordCollection): Field[] {
  return [
    createIntegrationDataField(collection),
    {
      name: 'integrationRows',
      type: 'array',
      label: 'Integracje',
      labels: { singular: 'integrację', plural: 'Integracje' },
      maxRows: 32,
      virtual: true,
      admin: {
        initCollapsed: false,
        isSortable: false,
        components: {
          Field: {
            path: '/components/admin/DocumentIntegrations#DocumentIntegrations',
            clientProps: { collection },
          },
          RowLabel: '/components/admin/DocumentIntegrations#IntegrationRowLabel',
        },
      },
      access: { read: ({ req }) => Boolean(req.user) },
      hooks: {
        beforeValidate: [persistIntegrationRows],
        afterRead: [
          ({ siblingData }) =>
            Object.entries(asRecord(siblingData.integrationData) ?? {}).map(([key, values]) => ({
              id: key,
              key,
              values,
            })),
        ],
      },
      fields: [
        {
          name: 'key',
          type: 'text',
          label: 'Integracja',
          required: true,
          admin: {
            components: { Field: '/components/admin/DocumentIntegrations#IntegrationSelectField' },
          },
        },
        {
          name: 'values',
          type: 'json',
          admin: {
            components: { Field: '/components/admin/DocumentIntegrations#IntegrationValuesField' },
          },
        },
      ],
    },
  ]
}

// Read the submitted row value before Payload hydrates the field from the previous document.
const persistIntegrationRows: FieldHook = ({ siblingData }) => {
  const rows: unknown = siblingData?.integrationRows
  if (rows === undefined || !siblingData) return
  if (!Array.isArray(rows) || rows.length > 32)
    throw new APIError('Nieprawidłowa lista integracji.', 400)

  const entries = new Map<string, Record<string, unknown>>()
  for (const row of rows as unknown[]) {
    const { key, values } = asRecord(row) ?? {}
    if (key == null || key === '') continue
    if (!isParameterKey(key) || entries.has(key))
      throw new APIError('Każdą integrację można dodać tylko raz.', 400)
    const parameters = asRecord(values)
    if (values != null && !parameters) throw new APIError('Nieprawidłowe dane integracji.', 400)
    entries.set(key, parameters ?? {})
  }
  siblingData.integrationData = Object.fromEntries(entries)
}
