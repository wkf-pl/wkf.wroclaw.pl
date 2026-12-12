'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button, toast, useAuth, useDocumentInfo, useListQuery, useSelection } from '@payloadcms/ui'
import type { Where } from 'payload'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { administratorRoleKey } from '@/modules/membership/role-configuration'
import { formatPasswordDeadline } from '@/modules/passwords/deadline-format'
import { unverifiedPasswordMessage } from './PasswordEditor'

export function useIsAdministrator() {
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
  const [unlocking, setUnlocking] = useState(false)

  async function unlockAccount(email: string) {
    setUnlocking(true)
    try {
      await postPasswordAction('unlock', { email })
      toast.success('Odblokowano logowanie użytkownika.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Nie udało się odblokować konta.')
    } finally {
      setUnlocking(false)
    }
  }

  if (!id || !administrator) return null
  return (
    <div className="wkf-password-actions">
      {typeof data?.email === 'string' && (
        <Button
          buttonStyle="secondary"
          disabled={unlocking}
          margin={false}
          onClick={() => void unlockAccount(data.email)}
          type="button"
        >
          {unlocking ? 'Odblokowywanie…' : 'Wymuś odblokowanie'}
        </Button>
      )}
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
        <RequirePasswordChange selection={{ ids: [Number(id)] }} />
      )}
    </div>
  )
}

type PasswordSelection = { ids: number[] } | { allMatching: { where?: Where; search?: string } }

export function PasswordBulkAction() {
  const administrator = useIsAdministrator()
  const { count, getSelectedIds, selectAll } = useSelection()
  const { query } = useListQuery()
  const marker = useRef<HTMLSpanElement>(null)
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null)

  useEffect(() => {
    const list = marker.current?.closest('.collection-list--users')
    if (!list || !count) return
    // Payload's selection toolbar moves between the list header and footer on small screens.
    const findToolbar = () => setToolbar(list.querySelector<HTMLElement>('.list-selection'))
    findToolbar()
    const observer = new MutationObserver(findToolbar)
    observer.observe(list, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [administrator, count])

  if (!administrator) return null
  const selection: PasswordSelection =
    selectAll === 'allAvailable'
      ? { allMatching: { where: query?.where, search: query?.search } }
      : { ids: getSelectedIds().map(Number).filter(Number.isSafeInteger) }

  return (
    <>
      <span hidden ref={marker} />
      {Boolean(count) &&
        toolbar &&
        createPortal(<RequirePasswordChange selection={selection} />, toolbar)}
    </>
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
  const result = (await response.json().catch(() => ({}))) as PasswordActionResult
  if (!response.ok)
    throw new Error(result.errors?.[0]?.message ?? 'Nie udało się wykonać operacji.')
  return result
}

function RequirePasswordChange({ selection }: { selection: PasswordSelection }) {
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
      const result = await postPasswordAction('require-password-change', { ...selection, dueAt })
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
    <details className="wkf-password-action">
      <summary>Wymuś zmianę hasła</summary>
      <div className="wkf-password-form wkf-password-action__panel">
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
        <Button
          buttonStyle="secondary"
          disabled={sending || (scheduled && !deadline)}
          margin={false}
          onClick={submit}
          type="button"
        >
          {sending ? 'Zapisywanie…' : 'Wymuś zmianę'}
        </Button>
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
