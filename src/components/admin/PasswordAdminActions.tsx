'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth, useDocumentInfo, useSelection } from '@payloadcms/ui'
import { useEffect, useState } from 'react'
import { administratorRoleKey } from '@/modules/membership/role-configuration'
import { formatPasswordDeadline } from '@/modules/passwords/deadline-format'
import { unverifiedPasswordMessage } from './PasswordEditor'

function useIsAdministrator() {
  const { user } = useAuth()
  const roles: unknown = user?.roles
  return (
    Array.isArray(roles) &&
    roles.some(
      (role: unknown) =>
        typeof role === 'object' &&
        role !== null &&
        'key' in role &&
        role.key === administratorRoleKey,
    )
  )
}

export function PasswordUserActions() {
  const { id, data } = useDocumentInfo()
  const administrator = useIsAdministrator()
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)

  if (!id || !administrator) return null
  return (
    <div className="wkf-password-actions">
      {data?.invitationPending ? (
        <div>
          <button
            className="btn btn--style-secondary"
            type="button"
            disabled={sending}
            onClick={async () => {
              setSending(true)
              setMessage('')
              try {
                const result = await postPasswordAction('resend-invitation', { id: Number(id) })
                setMessage(
                  result.sent ? 'Wysłano nowe zaproszenie.' : 'Nie udało się wysłać zaproszenia.',
                )
              } catch {
                setMessage('Nie udało się ponowić zaproszenia.')
              } finally {
                setSending(false)
              }
            }}
          >
            Wyślij zaproszenie ponownie
          </button>
          {message && <p role="status">{message}</p>}
        </div>
      ) : (
        <RequirePasswordChange ids={[Number(id)]} />
      )}
    </div>
  )
}

export function PasswordBulkAction() {
  const administrator = useIsAdministrator()
  const { getSelectedIds } = useSelection()
  if (!administrator) return null
  const ids = getSelectedIds().map(Number).filter(Number.isSafeInteger)

  return (
    <div className="wkf-password-actions">
      {ids.length > 0 && <RequirePasswordChange ids={ids} />}
      <RequirePasswordChange legacy />
    </div>
  )
}

type PasswordActionResult = {
  sent?: boolean
  requiredAt?: string
  affected?: number
  errors?: { message?: string }[]
}

async function postPasswordAction(path: string, data: object): Promise<PasswordActionResult> {
  const response = await fetch('/api/users/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  const result = (await response.json()) as PasswordActionResult
  if (!response.ok)
    throw new Error(result.errors?.[0]?.message ?? 'Nie udało się wykonać operacji.')
  return result
}

function RequirePasswordChange({ ids = [], legacy = false }: { ids?: number[]; legacy?: boolean }) {
  const [scheduled, setScheduled] = useState(false)
  const [deadline, setDeadline] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)

  async function submit() {
    if (sending || (scheduled && !deadline)) return
    const dueAt = scheduled ? new Date(deadline).toISOString() : null
    setSending(true)
    setMessage('')
    try {
      const result = await postPasswordAction('require-password-change', { ids, dueAt, legacy })
      setMessage(
        result.requiredAt
          ? `Liczba zaktualizowanych kont: ${result.affected}. Termin: ${formatPasswordDeadline(result.requiredAt)}.`
          : 'Zapisano wymóg zmiany hasła.',
      )
      window.dispatchEvent(new Event('wkf-password-updated'))
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nie udało się ustawić terminu.')
    } finally {
      setSending(false)
    }
  }

  return (
    <details>
      <summary>
        {legacy ? 'Wyznacz termin dla kont ze starymi hasłami' : 'Wymuś zmianę hasła'}
      </summary>
      <div className="wkf-password-form">
        {legacy ? (
          <p>Dotychczasowe konta bez nowego hasła dostaną 30 dni na zmianę.</p>
        ) : (
          <label>
            Termin
            <select
              value={scheduled ? 'later' : 'now'}
              onChange={(event) => setScheduled(event.target.value === 'later')}
            >
              <option value="now">Natychmiast</option>
              <option value="later">Od wskazanego terminu</option>
            </select>
          </label>
        )}
        {scheduled && (
          <label>
            Data i godzina w strefie urządzenia
            <input
              type="datetime-local"
              value={deadline}
              onChange={(event) => setDeadline(event.target.value)}
            />
          </label>
        )}
        <button
          className="btn btn--style-secondary"
          type="button"
          onClick={submit}
          disabled={sending || (scheduled && !deadline)}
        >
          {sending ? 'Zapisywanie…' : legacy ? 'Ustaw termin za 30 dni' : 'Wymuś zmianę'}
        </button>
        {message && <p role="status">{message}</p>}
      </div>
    </details>
  )
}

export function PasswordStatusBanner() {
  const router = useRouter()
  const { user } = useAuth()
  const [status, setStatus] = useState<{ dueAt?: string; unverified?: boolean }>({})

  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    async function refresh() {
      try {
        const response = await fetch('/api/users/password-status', { cache: 'no-store' })
        if (response.status === 401) {
          router.replace('/admin/login')
        } else if (response.ok && !cancelled) {
          const value = await response.json()
          if (!cancelled) setStatus(value)
        }
      } catch {
        // Keep the last known deadline during a temporary connectivity failure.
      }
    }
    void refresh()
    const timer = setInterval(refresh, 60_000)
    window.addEventListener('focus', refresh)
    window.addEventListener('wkf-password-updated', refresh)
    return () => {
      cancelled = true
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('wkf-password-updated', refresh)
    }
  }, [router, user?.id])

  if (!user || !status.dueAt) return null
  return (
    <div className="wkf-password-notice" role="status">
      {status.unverified
        ? unverifiedPasswordMessage(status.dueAt)
        : `Zmień hasło do ${formatPasswordDeadline(status.dueAt)}.`}{' '}
      <Link href="/admin/account">Otwórz ustawienia konta</Link>
    </div>
  )
}
