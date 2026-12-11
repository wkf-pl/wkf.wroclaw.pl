import Link from 'next/link'
import config from '@payload-config'
import { createLocalReq, getPayload } from 'payload'
import { PasswordEditor } from '@/components/admin/PasswordEditor'
import { findPasswordTokenAccount } from '@/modules/passwords/account-state'

export const dynamic = 'force-dynamic'
export const metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' }

export default async function PasswordResetPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const payload = await getPayload({ config })
  const req = await createLocalReq({}, payload)
  const account = await findPasswordTokenAccount(req, token)
  const invitation = Boolean(account?.invitationPending)

  return (
    <main className="wkf-password-page wkf-password-link-page">
      <h1>{invitation ? 'Ustaw hasło do konta WKF' : 'Ustaw nowe hasło'}</h1>
      {account ? (
        <PasswordEditor mode="reset" token={token} initialDisplayName={account.displayName} />
      ) : (
        <p role="status">
          Link jest nieważny lub wygasł. <Link href="/admin/forgot">Poproś o nowy link</Link>.
        </p>
      )}
    </main>
  )
}
