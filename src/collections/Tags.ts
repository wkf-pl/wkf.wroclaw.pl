import { getRelationshipId } from '@/lib/relationships'
import { APIError, type Access, type CollectionConfig, type PayloadRequest } from 'payload'

import {
  invalidateListingsAfterChange,
  invalidateListingsAfterDelete,
} from '@/modules/cache/invalidate-public-data'
import { populateSlugFromName } from '@/modules/content/slug'
import { createTagBatch } from '@/modules/content/tag-batch'
import {
  createRelatedContentJoinFields,
  getRpgSystemTagFilter,
} from '@/modules/content/taxonomy-fields'
import { isMember } from '@/modules/members/member-profile'
import {
  clientUserHasRole,
  clientUserHasUnrestrictedResourcePermission,
} from '@/modules/membership/permission-resolution'
import { createRolePermissionAccess } from '@/modules/membership/role-access'

const createTags = createRolePermissionAccess({ operation: 'create', resource: 'tags' })
const deleteTags = createRolePermissionAccess({ operation: 'delete', resource: 'tags' })
const readTagsByRole = createRolePermissionAccess({
  anonymousAccess: true,
  operation: 'read',
  resource: 'tags',
})
const readTags: Access = async (arguments_) => {
  const roleAccess = await readTagsByRole(arguments_)
  if (roleAccess !== false) return roleAccess

  return (await isMember(arguments_.req)) ? getRpgSystemTagFilter(arguments_.req) : false
}
const updateTags = createRolePermissionAccess({ operation: 'update', resource: 'tags' })
const groupIconsByRequest = new WeakMap<PayloadRequest, Map<number, Promise<string | null>>>()

function loadGroupIcon(req: PayloadRequest, id: number): Promise<string | null> {
  let icons = groupIconsByRequest.get(req)
  if (!icons) groupIconsByRequest.set(req, (icons = new Map()))
  const cachedIcon = icons.get(id)
  if (cachedIcon) return cachedIcon

  const icon = req.payload
    .findByID({
      collection: 'tag-groups',
      id,
      depth: 0,
      disableErrors: true,
      overrideAccess: false,
      req,
      select: { iconName: true },
    })
    .then((group) => group?.iconName ?? null)
  icons.set(id, icon)
  return icon
}

export const Tags: CollectionConfig = {
  slug: 'tags',
  access: {
    create: createTags,
    delete: deleteTags,
    read: readTags,
    update: updateTags,
  },
  admin: {
    components: { beforeList: ['/components/admin/TagBulkCreate#TagBulkCreate'] },
    defaultColumns: ['name', 'group', 'slug', 'description', 'updatedAt'],
    group: 'Treści',
    hidden: ({ user }) =>
      clientUserHasRole(user, 'member') &&
      !clientUserHasUnrestrictedResourcePermission(user, 'tags', 'read'),
    listSearchableFields: ['displayName', 'slug'],
    useAsTitle: 'displayName',
    pagination: {
      limits: [10, 25, 50],
    },
  },
  endpoints: [
    {
      path: '/bulk-create',
      method: 'post',
      handler: async (req) => {
        if (!req.user || (await createTags({ req })) !== true) {
          throw new APIError('Brak uprawnień do dodawania tagów.', 403)
        }
        return createTagBatch(req)
      },
    },
  ],
  forceSelect: { name: true, group: true, groupIcon: true },
  fields: [
    {
      name: 'groupIcon',
      type: 'text',
      virtual: true,
      admin: { hidden: true },
      hooks: {
        afterRead: [
          ({ req, siblingData }) => {
            const group = siblingData?.group
            if (group && typeof group === 'object' && 'iconName' in group) return group.iconName
            const id = getRelationshipId(group)
            return typeof id === 'number' ? loadGroupIcon(req, id) : null
          },
        ],
      },
    },
    {
      name: 'displayName',
      type: 'text',
      label: 'Pełna nazwa',
      admin: { hidden: true },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          admin: {
            width: '66.667%',
            components: { Cell: '/components/admin/TagNameCell#TagNameCell' },
          },
          label: 'Nazwa',
          required: true,
        },
        {
          name: 'group',
          type: 'relationship',
          admin: { width: '33.333%' },
          relationTo: 'tag-groups',
          label: 'Grupa tagów',
          index: true,
        },
      ],
    },
    {
      name: 'slug',
      type: 'text',
      admin: {
        description: 'Adres jest tworzony automatycznie z nazwy.',
        position: 'sidebar',
      },
      hooks: {
        beforeValidate: [populateSlugFromName],
      },
      index: true,
      label: 'Slug',
      required: true,
      unique: true,
    },
    {
      name: 'description',
      type: 'textarea',
      label: 'Opis',
    },
    ...createRelatedContentJoinFields('tags'),
  ],
  hooks: {
    beforeChange: [
      async ({ data, originalDoc, req }) => {
        const id = getRelationshipId(Object.hasOwn(data, 'group') ? data.group : originalDoc?.group)
        const name = data.name ?? originalDoc?.name
        const group =
          id === undefined
            ? null
            : await req.payload.findByID({
                collection: 'tag-groups',
                id,
                depth: 0,
                overrideAccess: true,
                req,
                disableErrors: true,
              })
        return { ...data, displayName: group ? `${group.name} › ${name}` : name }
      },
    ],
    afterChange: [invalidateListingsAfterChange],
    afterDelete: [invalidateListingsAfterDelete],
  },
  labels: {
    plural: 'Tagi',
    singular: 'Tag',
  },
}
