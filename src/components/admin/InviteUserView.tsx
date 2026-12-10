import type { AdminViewServerProps } from 'payload'
import { isAdministrator } from '@/modules/membership/role-access'
import { InviteUserForm } from './InviteUserForm'

export async function InviteUserView({ initPageResult }: AdminViewServerProps) {
  const { req } = initPageResult
  if (!(await isAdministrator(req))) return <p>Zaproszenia mogą wysyłać administratorzy.</p>

  const { docs } = await req.payload.find({
    collection: 'roles',
    pagination: false,
    depth: 0,
    req,
  })

  return (
    <section className="wkf-password-page">
      <h1>Dodaj użytkownika</h1>
      <p>Użytkownik ustawi hasło z linku, który wyślemy na podany adres e-mail.</p>
      <InviteUserForm roles={docs.map(({ id, name }) => ({ id, name }))} />
    </section>
  )
}
