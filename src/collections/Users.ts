import type { CollectionConfig } from 'payload'
import { formatAdminURL } from 'payload/shared'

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
  findPasswordTokenAccount,
  passwordPolicyBridge,
  protectPasswordWrites,
  storePasswordState,
} from '@/modules/passwords/account-state'
import { formatPasswordDeadline } from '@/modules/passwords/deadline-format'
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
    unlock: ({ req }) => isAdministrator(req),
    update: updateUsers,
  },
  admin: {
    custom: { wkfUseAccountFields: true },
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
    forgotPassword: {
      generateEmailHTML: async ({ req, token } = {}) => {
        if (!req || !token) throw new Error('Password reset email requires a request and token.')

        const account = await findPasswordTokenAccount(req, token)
        if (!account?.resetPasswordExpiration) {
          throw new Error('Password reset email requires a valid expiration date.')
        }

        const deadline = formatPasswordDeadline(account.resetPasswordExpiration)
        const { admin, routes, serverURL } = req.payload.config
        const url = formatAdminURL({
          adminRoute: routes.admin,
          path: `${admin.routes.reset}/${encodeURIComponent(token)}`,
          serverURL,
        })
          .replaceAll('&', '&amp;')
          .replaceAll('"', '&quot;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;')

        return `<p>Dzień dobry,</p>
<p>Otrzymałeś tę wiadomość, ponieważ Ty (lub ktoś inny) poprosiłeś o zresetowanie hasła do Twojego konta.</p>
<p>Kliknij poniższy link lub wklej go w przeglądarce, aby zakończyć proces:</p>
<p><a href="${url}">${url}</a></p>
<p>Link jest ważny do ${deadline} (czasu polskiego).</p>
<p>Jeśli nie prosiłeś o zmianę hasła, zignoruj tę wiadomość, a Twoje hasło pozostanie niezmienione.</p>
<p>-- <br>To jest wiadomość wygenerowana automatycznie, nie odpowiadaj na nią.</p>`
      },
    },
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
      name: 'email',
      type: 'email',
      admin: {
        components: {
          Cell: '/components/admin/UserIdentity#UserEmailCell',
          Field: '/components/admin/UserPasswordFields#UserEmailField',
        },
      },
      label: 'Adres e-mail',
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
