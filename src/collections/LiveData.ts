import { APIError, type Access, type CollectionConfig, type Endpoint } from 'payload'

import { isAdministrator } from '@/modules/membership/role-access'
import { clientUserHasRole } from '@/modules/membership/permission-resolution'
import { administratorRoleKey } from '@/modules/membership/role-configuration'
import { approvedHeaders, approvedOrigins, buildRequestURL } from '@/modules/live-data/connection'
import {
  isParameterKey,
  isParameterValue,
  isScalar,
  isRecordCollection,
  type Parameter,
  type RequestParameter,
} from '@/modules/live-data/parameters'
import { tokenEndpoints } from '@/modules/live-data/secrets'

const administratorAccess: Access = ({ req }) => isAdministrator(req)
const deny = () => false
const configurationAccess: CollectionConfig['access'] = {
  read: administratorAccess,
  create: administratorAccess,
  update: administratorAccess,
  delete: deny,
}
const administration: CollectionConfig['admin'] = {
  group: 'Administracja',
  useAsTitle: 'name',
  hidden: ({ user }) => !clientUserHasRole(user, administratorRoleKey),
}

export const LiveDataIntegrations: CollectionConfig = {
  slug: 'live-data-integrations',
  labels: { singular: 'Integracja danych', plural: 'Integracje danych' },
  access: configurationAccess,
  admin: administration,
  endpoints: tokenEndpoints,
  fields: [
    { name: 'name', type: 'text', label: 'Nazwa', required: true, maxLength: 120 },
    {
      name: 'key',
      type: 'text',
      label: 'Identyfikator',
      required: true,
      unique: true,
      validate: (value: unknown) =>
        isParameterKey(value) || 'Podaj poprawny identyfikator integracji.',
    },
    { name: 'active', type: 'checkbox', label: 'Aktywna', defaultValue: true },
    {
      name: 'origin',
      type: 'text',
      label: 'Adres HTTPS',
      required: true,
      admin: {
        description: 'Adresy dopuszczone przez konfigurację wdrożenia.',
        components: {
          Field: {
            path: '/components/admin/LiveDataFields#ApprovedOriginField',
            clientProps: { origins: approvedOrigins() },
          },
        },
      },
      validate: (value: unknown) =>
        (typeof value === 'string' && approvedOrigins().includes(value)) ||
        'Adres nie znajduje się na liście zatwierdzonych hostów.',
    },
    {
      name: 'authentication',
      type: 'select',
      label: 'Uwierzytelnianie',
      required: true,
      defaultValue: 'none',
      options: [
        { label: 'Brak', value: 'none' },
        { label: 'Bearer', value: 'bearer' },
        { label: 'Klucz w nagłówku', value: 'header' },
      ],
    },
    {
      name: 'keyHeader',
      type: 'text',
      label: 'Nagłówek klucza',
      admin: { condition: (data) => data.authentication === 'header' },
    },
    {
      name: 'tokenSettings',
      type: 'ui',
      admin: { components: { Field: '/components/admin/LiveDataToken#LiveDataToken' } },
    },
    {
      name: 'parameters',
      type: 'array',
      label: 'Parametry',
      maxRows: 32,
      fields: [
        { name: 'key', type: 'text', label: 'Klucz', required: true },
        { name: 'label', type: 'text', label: 'Etykieta', required: true, maxLength: 120 },
        {
          name: 'type',
          type: 'select',
          label: 'Typ',
          required: true,
          options: [
            { label: 'Tekst', value: 'text' },
            { label: 'Liczba całkowita', value: 'integer' },
            { label: 'Data', value: 'date' },
            { label: 'Tak lub nie', value: 'boolean' },
          ],
        },
        {
          name: 'origin',
          type: 'select',
          label: 'Gdzie ustawia się wartość',
          required: true,
          options: [
            { label: 'W rekordzie', value: 'record' },
            { label: 'W bloku', value: 'block' },
            { label: 'W rekordzie z nadpisaniem w bloku', value: 'override' },
          ],
        },
        {
          name: 'collection',
          type: 'select',
          label: 'Kolekcja',
          options: [
            { label: 'Wydarzenia', value: 'events' },
            { label: 'Miejsca', value: 'locations' },
          ],
          admin: {
            condition: (_data, siblingData) =>
              siblingData.origin === 'record' || siblingData.origin === 'override',
          },
        },
        {
          name: 'defaultValue',
          type: 'json',
          label: 'Wartość domyślna',
          validate: (value: unknown) =>
            value == null || isScalar(value) || 'Podaj pojedynczą wartość.',
          admin: {
            components: { Field: '/components/admin/LiveDataFields#ParameterDefaultField' },
          },
        },
        {
          name: 'options',
          type: 'json',
          label: 'Dozwolone wartości',
          admin: { description: 'Opcjonalna lista wartości JSON.' },
        },
      ],
    },
  ],
  hooks: {
    beforeChange: [
      ({ data, originalDoc, operation }) => {
        const configuration = { ...originalDoc, ...data }
        if (operation === 'update' && configuration.key !== originalDoc?.key)
          throw new APIError('Identyfikator integracji jest trwały.', 400)
        if (
          configuration.authentication === 'header' &&
          !approvedHeaders().includes(configuration.keyHeader)
        ) {
          throw new APIError('Wybierz zatwierdzony nagłówek klucza.', 400)
        }
        const keys = new Set<string>()
        for (const parameter of (configuration.parameters ?? []) as Parameter[]) {
          const options = parameter.options
          if (
            !isParameterKey(parameter.key) ||
            keys.has(parameter.key) ||
            (parameter.origin !== 'block' && !isRecordCollection(parameter.collection)) ||
            (options != null &&
              (!Array.isArray(options) ||
                !options.length ||
                options.length > 100 ||
                options.some(
                  (value) => !isParameterValue({ ...parameter, options: undefined }, value),
                ))) ||
            (parameter.defaultValue != null && !isParameterValue(parameter, parameter.defaultValue))
          ) {
            throw new APIError('Nieprawidłowa definicja parametru integracji.', 400)
          }
          keys.add(parameter.key)
        }
        return data
      },
    ],
  },
}

export const sourceCatalogEndpoint: Endpoint = {
  path: '/catalog',
  method: 'get',
  async handler(req) {
    if (!req.user) return new Response(null, { status: 403 })
    const [integrations, sources] = await Promise.all([
      req.payload.find({
        collection: 'live-data-integrations',
        depth: 0,
        pagination: false,
        where: { active: { equals: true } },
        overrideAccess: true,
        select: { name: true, key: true, parameters: true },
        req,
      }),
      req.payload.find({
        collection: 'live-data-sources',
        depth: 0,
        pagination: false,
        where: { active: { equals: true } },
        overrideAccess: true,
        select: { name: true, integration: true, parameters: true },
        req,
      }),
    ])
    const activeIDs = new Set(integrations.docs.map(({ id }) => id))
    return Response.json(
      {
        integrations: integrations.docs,
        sources: sources.docs.filter(
          ({ integration }) => typeof integration === 'number' && activeIDs.has(integration),
        ),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  },
}

export const LiveDataSources: CollectionConfig = {
  slug: 'live-data-sources',
  labels: { singular: 'Źródło danych', plural: 'Źródła danych' },
  access: configurationAccess,
  admin: administration,
  endpoints: [sourceCatalogEndpoint],
  fields: [
    { name: 'name', type: 'text', label: 'Nazwa', required: true, maxLength: 120 },
    { name: 'active', type: 'checkbox', label: 'Aktywne', defaultValue: true },
    {
      name: 'integration',
      type: 'relationship',
      label: 'Integracja',
      relationTo: 'live-data-integrations',
      required: true,
    },
    {
      name: 'path',
      type: 'text',
      label: 'Ścieżka GET',
      maxLength: 300,
      required: true,
      admin: { description: 'Przykład /events/{eventId}/availability.' },
    },
    {
      name: 'responseField',
      type: 'text',
      label: 'Pole odpowiedzi JSON',
      maxLength: 250,
      admin: { description: 'Przykład data.remaining. Puste pole oznacza odpowiedź tekstową.' },
      validate: (value: unknown) =>
        !value ||
        (typeof value === 'string' && value.split('.').every(isParameterKey)) ||
        'Podaj poprawną ścieżkę pola JSON.',
    },
    {
      name: 'parameters',
      type: 'array',
      label: 'Parametry żądania',
      maxRows: 32,
      fields: [
        { name: 'key', type: 'text', label: 'Klucz parametru integracji', required: true },
        { name: 'name', type: 'text', label: 'Nazwa w żądaniu', required: true },
        {
          name: 'placement',
          type: 'select',
          label: 'Część adresu',
          required: true,
          options: [
            { label: 'Ścieżka', value: 'path' },
            { label: 'Zapytanie', value: 'query' },
          ],
        },
        { name: 'required', type: 'checkbox', label: 'Wymagany', defaultValue: true },
      ],
    },
  ],
  hooks: {
    beforeChange: [
      async ({ data, originalDoc, req }) => {
        const configuration = { ...originalDoc, ...data }
        const integration = await req.payload.findByID({
          collection: 'live-data-integrations',
          id: configuration.integration,
          depth: 0,
          req,
          overrideAccess: false,
        })
        const parameters = (configuration.parameters ?? []) as RequestParameter[]
        const keys = new Set<string>()
        const destinations = new Set<string>()
        const sample = new Map<string, string>()
        for (const parameter of parameters) {
          const destination = [parameter.placement, parameter.name].join(':')
          if (
            !integration.parameters?.some(({ key }) => key === parameter.key) ||
            keys.has(parameter.key) ||
            destinations.has(destination) ||
            !isParameterKey(parameter.name)
          ) {
            throw new APIError('Nieprawidłowe przypisanie parametru źródła.', 400)
          }
          keys.add(parameter.key)
          destinations.add(destination)
          sample.set(parameter.key, 'sample')
        }
        if (!buildRequestURL(integration.origin, configuration.path, parameters, sample)) {
          throw new APIError(
            'Ścieżka źródła nie pasuje do parametrów lub zatwierdzonego adresu.',
            400,
          )
        }
        return data
      },
    ],
  },
}

export const IntegrationSecrets: CollectionConfig = {
  slug: 'integration-secrets',
  admin: { hidden: true },
  access: { read: deny, create: deny, update: deny, delete: deny },
  graphQL: false,
  fields: [
    {
      name: 'integration',
      type: 'relationship',
      relationTo: 'live-data-integrations',
      unique: true,
      required: true,
    },
    { name: 'ciphertext', type: 'text', required: true },
  ],
}
