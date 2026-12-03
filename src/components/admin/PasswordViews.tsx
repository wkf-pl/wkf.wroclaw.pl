import Link from 'next/link'
import type { AdminViewServerProps } from 'payload'
import { PasswordEditor } from './PasswordEditor'

export async function FirstPasswordView({ initPageResult }: AdminViewServerProps) {
  return (
    <section className="wkf-password-page">
      <h1>Utwórz konto administratora</h1>
      <PasswordEditor mode="bootstrap" />
      <Link href={initPageResult.req.payload.config.routes.admin}>Wróć do panelu</Link>
    </section>
  )
}
