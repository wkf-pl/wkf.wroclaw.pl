import type { CollectionConfig } from 'payload'

import { createBooleanSwitchAdmin } from '@/components/admin/boolean-switch-config'
import { invalidateAllPublicDataAfterChange } from '@/modules/cache/invalidate-public-data'
import { createRolePermissionAccess, isAdministrator } from '@/modules/membership/role-access'
import { clientUserHasResourcePermission } from '@/modules/membership/permission-resolution'
import {
  assignDefaultUserRole,
  deleteUserMemberData,
  unpublishProfileWithoutMemberRole,
} from '@/modules/members/user-lifecycle'

import {
  passwordPolicyBridge,
  protectPasswordWrites,
  storePasswordState,
} from '@/modules/passwords/account-state'
import { passwordEndpoints } from '@/modules/passwords/endpoints'

const managedPasswordFields = {
  admin: { hidden: true },
  access: { create: () => false, update: () => false },
} as const

const readUsers = createRolePermissionAccess({
  operation: 'read',
  resource: 'users',
  selfAccess: true,
})
const updateUsers = createRolePermissionAccess({
  operation: 'update',
  resource: 'users',
  selfAccess: true,
})
const deleteUsers = createRolePermissionAccess({ operation: 'delete', resource: 'users' })

export const Users: CollectionConfig = {
  slug: 'users',
  access: {
    admin: ({ req }) => Boolean(req.user),
    create: ({ req }) => isAdministrator(req),
    delete: deleteUsers,
    read: readUsers,
    update: updateUsers,
  },
  admin: {
    defaultColumns: ['displayName', 'email', 'roles', 'updatedAt'],
    group: 'Administracja',
    components: {
      beforeListTable: ['/components/admin/PasswordAdminActions#PasswordBulkAction'],
      edit: {
        beforeDocumentControls: ['/components/admin/PasswordAdminActions#PasswordUserActions'],
      },
      views: {
        invite: {
          exact: true,
          path: '/create',
          Component: '/components/admin/InviteUserView#InviteUserView',
        },
      },
    },
    hidden: ({ user }) => !clientUserHasResourcePermission(user, 'users', 'read'),
    listSearchableFields: ['displayName', 'roles'],
    useAsTitle: 'displayName',
  },
  auth: {
    depth: 1,
  },
  custom: { wkfPasswordPolicy: passwordPolicyBridge },
  endpoints: passwordEndpoints,
  disableDuplicate: true,
  disableBulkEdit: true,
  forceSelect: {
    invitationPending: true,
    passwordPolicyVersion: true,
    passwordChangeRequiredAt: true,
    passwordBreachCheckDueAt: true,
  },
  fields: [
    {
      name: 'invitationPending',
      type: 'checkbox',
      ...managedPasswordFields,
      admin: createBooleanSwitchAdmin({ hidden: true }),
    },
    { name: 'passwordPolicyVersion', type: 'number', ...managedPasswordFields },
    { name: 'passwordChangeRequiredAt', type: 'date', ...managedPasswordFields },
    { name: 'passwordBreachCheckDueAt', type: 'date', ...managedPasswordFields },
    {
      name: 'email',
      type: 'email',
      admin: {
        components: {
          Cell: '/components/admin/UserIdentity#UserEmailCell',
        },
      },
      label: 'Adres e-mail',
    },
    {
      name: 'displayName',
      type: 'text',
      admin: {
        components: {
          Cell: '/components/admin/UserIdentity#UserDisplayNameCell',
        },
      },
      label: 'Nazwa wyświetlana',
      required: true,
      unique: true,
    },
    {
      name: 'roles',
      type: 'relationship',
      access: {
        create: ({ req }) => isAdministrator(req),
        update: ({ req }) => isAdministrator(req),
      },
      hasMany: true,
      label: 'Role',
      relationTo: 'roles',
      required: true,
    },
  ],
  hooks: {
    afterChange: [
      unpublishProfileWithoutMemberRole,
      async (arguments_) => {
        if (arguments_.doc.displayName !== arguments_.previousDoc?.displayName) {
          await invalidateAllPublicDataAfterChange(arguments_)
        }
        return arguments_.doc
      },
    ],
    beforeChange: [storePasswordState],
    beforeOperation: [protectPasswordWrites],
    beforeDelete: [deleteUserMemberData],
    beforeValidate: [assignDefaultUserRole],
  },
  labels: {
    plural: 'Użytkownicy',
    singular: 'Użytkownik',
  },
}
