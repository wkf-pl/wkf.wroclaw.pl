import { AccountView as DefaultAccountView } from '@payloadcms/next/views'
import { DefaultEditView, Gutter } from '@payloadcms/ui'
import type { AdminViewServerProps, Data, FormState } from 'payload'

import { AccountProfileButton } from '@/components/admin/AccountProfileButton'
import { PasswordEditor } from './PasswordEditor'

type AccountViewProperties = AdminViewServerProps & {
  doc?: Data
  formState?: FormState
}

export async function AccountView(properties: AccountViewProperties) {
  if (properties.doc) {
    const { displayName, id } = properties.doc

    return (
      <>
        <DefaultEditView
          BeforeDocumentControls={<AccountProfileButton />}
          documentSubViewType="default"
          formState={properties.formState ?? {}}
          viewType="account"
        />
        {(typeof id === 'number' || typeof id === 'string') && (
          <Gutter>
            <details className="wkf-account-password">
              <summary>Zmień hasło</summary>
              <PasswordEditor
                mode="account"
                initialDisplayName={typeof displayName === 'string' ? displayName : undefined}
                userId={id}
              />
            </details>
          </Gutter>
        )}
      </>
    )
  }

  return <DefaultAccountView {...properties} />
}
