'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'

export function InviteUserForm({ roles }: { roles: { id: number; name: string }[] }) {
  const [result, setResult] = useState<{ id: number; sent: boolean }>()
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending) return
    const form = new FormData(event.currentTarget)
    setSending(true)
    setError('')
    try {
      const response = await fetch('/api/users/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: form.get('email'),
          displayName: form.get('displayName'),
          roles: form.getAll('roles').map(Number),
        }),
      })
      const data = (await response.json()) as {
        id?: number
        sent?: boolean
        errors?: { message?: string }[]
      }
      if (!response.ok || !data.id) {
        setError(data.errors?.[0]?.message ?? 'Nie udało się utworzyć konta.')
      } else {
        setResult({ id: data.id, sent: data.sent === true })
      }
    } catch {
      setError('Nie udało się połączyć z serwerem.')
    } finally {
      setSending(false)
    }
  }

  if (result) {
    return (
      <div role="status">
        <p>
          {result.sent
            ? 'Konto utworzone. Wysłano zaproszenie.'
            : 'Konto utworzone. Wysyłka zaproszenia się nie powiodła. Ponów ją na karcie użytkownika.'}
        </p>
        <Link href={'/admin/collections/users/' + result.id}>Otwórz konto użytkownika</Link>
      </div>
    )
  }

  return (
    <form className="wkf-password-form" onSubmit={submit}>
      <label>
        Adres e-mail
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Nazwa wyświetlana
        <input name="displayName" required />
      </label>
      <label>
        Role
        <select name="roles" multiple size={Math.min(roles.length, 6)}>
          {roles.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="btn btn--style-primary" type="submit" disabled={sending}>
        {sending ? 'Wysyłanie…' : 'Utwórz konto i wyślij zaproszenie'}
      </button>
    </form>
  )
}
