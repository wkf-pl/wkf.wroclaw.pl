import type { CollectionConfig } from 'payload'
import { adminOnly } from '@/access/adminOnly'

export const PasswordPolicyAudit: CollectionConfig = {
  slug: 'password-policy-audit',
  labels: { singular: 'Wymóg zmiany hasła', plural: 'Rejestr zmian haseł' },
  admin: {
    group: 'Administracja',
    useAsTitle: 'requiredAt',
    defaultColumns: ['createdAt', 'actorId', 'requiredAt', 'reason'],
  },
  lockDocuments: false,
  access: {
    create: () => false,
    read: adminOnly,
    update: () => false,
    delete: () => false,
  },
  fields: [
    { name: 'actorId', type: 'text', label: 'ID administratora', required: true },
    { name: 'accountIds', type: 'json', label: 'ID kont', required: true },
    { name: 'requiredAt', type: 'date', label: 'Termin zmiany', required: true },
    { name: 'reason', type: 'text', label: 'Powód', required: true },
  ],
}
