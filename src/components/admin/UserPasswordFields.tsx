'use client'

import { Button, Drawer, EmailField, useAuth, useDocumentInfo, useModal } from '@payloadcms/ui'
import type { EmailFieldClientComponent } from 'payload'
import { useId } from 'react'

import { useIsAdministrator } from './PasswordAdminActions'
import { PasswordEditor } from './PasswordEditor'

export const UserEmailField: EmailFieldClientComponent = (props) => {
  const { id, data } = useDocumentInfo()
  const { user } = useAuth()
  const administrator = useIsAdministrator()
  const { isModalOpen, openModal } = useModal()
  const drawerSlug = 'wkf-change-password-' + useId()
  const canChangePassword = Boolean(user && (administrator || String(user.id) === String(id)))

  if (!id) return null

  return (
    <div className="wkf-user-email">
      <EmailField {...props} />
      {canChangePassword && (
        <>
          <Button
            buttonStyle="secondary"
            disabled={Boolean(data?.invitationPending)}
            extraButtonProps={{
              'aria-expanded': isModalOpen(drawerSlug),
              'aria-haspopup': 'dialog',
            }}
            margin={false}
            onClick={() => openModal(drawerSlug)}
            type="button"
          >
            Zmień hasło
          </Button>
          <Drawer className="wkf-password-drawer" slug={drawerSlug} title="Zmiana hasła">
            {isModalOpen(drawerSlug) && (
              <PasswordEditor
                mode="account"
                initialDisplayName={
                  typeof data?.displayName === 'string' ? data.displayName : undefined
                }
                userId={id}
                inDrawer
              />
            )}
          </Drawer>
        </>
      )}
    </div>
  )
}
