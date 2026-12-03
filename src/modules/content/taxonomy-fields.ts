import type { Field, PayloadRequest, Where } from 'payload'

export async function getRpgSystemTagFilter(req: PayloadRequest): Promise<false | Where> {
  const slug = 'system-rpg'
  const { docs } = await req.payloadDataLoader.find({
    collection: 'tag-groups',
    depth: 0,
    limit: 0,
    overrideAccess: true,
    pagination: false,
    req,
    select: { slug: true },
    sort: 'id',
    where: { or: [{ slug: { equals: slug } }, { name: { equals: 'System RPG' } }] },
  })
  const group = docs.find((candidate) => candidate.slug === slug) ?? docs[0]
  return group ? { group: { equals: group.id } } : false
}

type TaxonomyFieldsOptions = {
  position?: 'main' | 'sidebar'
  width?: string
}

export function createTaxonomyFields({
  position = 'sidebar',
  width,
}: TaxonomyFieldsOptions = {}): Field[] {
  const adminPosition = position === 'sidebar' ? { position: 'sidebar' as const } : {}
  const adminWidth = width ? { width } : {}

  return [
    {
      name: 'topics',
      type: 'relationship',
      admin: {
        description: 'Czego dotyczy ta treść? Możesz wybrać kilka tematów.',
        ...adminPosition,
        ...adminWidth,
        placeholder: '<brak>',
      },
      hasMany: true,
      label: 'Tematy',
      relationTo: 'topics',
    },
    {
      name: 'tags',
      type: 'relationship',
      admin: {
        description: 'Po jakich cechach czytelnik będzie szukać tej treści?',
        ...adminPosition,
        ...adminWidth,
        placeholder: '<brak>',
      },
      hasMany: true,
      label: 'Tagi',
      relationTo: 'tags',
    },
  ]
}

export function createRelatedContentJoinFields(taxonomyField: 'topics' | 'tags'): Field[] {
  return [
    {
      name: 'relatedPages',
      type: 'join',
      admin: {
        components: {
          Field: '/components/admin/TaxonomyRelatedContentJoin#TaxonomyRelatedContentJoin',
        },
        defaultColumns: ['fullTitle', 'slug', '_status', 'publishedAt', 'updatedAt'],
      },
      collection: 'pages',
      defaultLimit: 20,
      label: 'Powiązane strony',
      on: taxonomyField,
    },
    {
      name: 'relatedPosts',
      type: 'join',
      admin: {
        components: {
          Field: '/components/admin/TaxonomyRelatedContentJoin#TaxonomyRelatedContentJoin',
        },
        defaultColumns: ['title', 'slug', '_status', 'publishedAt', 'updatedAt'],
      },
      collection: 'posts',
      defaultLimit: 20,
      label: 'Powiązane wpisy',
      on: taxonomyField,
    },
    {
      name: 'relatedEvents',
      type: 'join',
      admin: {
        components: {
          Field: '/components/admin/TaxonomyRelatedContentJoin#TaxonomyRelatedContentJoin',
        },
        defaultColumns: ['title', 'cycle', 'startAt', '_status'],
      },
      collection: 'events',
      defaultLimit: 20,
      label: 'Powiązane wydarzenia',
      on: taxonomyField,
    },
    {
      name: 'relatedEventCycles',
      type: 'join',
      admin: {
        components: {
          Field: '/components/admin/TaxonomyRelatedContentJoin#TaxonomyRelatedContentJoin',
        },
        defaultColumns: ['title', 'slug', '_status', 'publishedAt'],
      },
      collection: 'event-cycles',
      defaultLimit: 20,
      label: 'Powiązane cykle wydarzeń',
      on: taxonomyField,
    },
  ]
}
