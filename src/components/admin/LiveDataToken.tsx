'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import { useEffect, useState } from 'react'

export function LiveDataToken() {
  const { id } = useDocumentInfo()
  const [token, setToken] = useState('')
  const [configured, setConfigured] = useState<boolean>()
  const [message, setMessage] = useState('')
  const endpoint = id ? `/api/live-data-integrations/${id}/token` : undefined

  useEffect(() => {
    if (!endpoint) return
    const controller = new AbortController()
    void fetch(endpoint, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Cannot read token status')
        setConfigured((await response.json()).configured === true)
      })
      .catch(() => {
        if (!controller.signal.aborted) setMessage('Nie udało się odczytać stanu tokenu.')
      })
    return () => controller.abort()
  }, [endpoint])

  if (!endpoint) return <p>Zapisz integrację, aby ustawić token.</p>

  async function save(value: string | null) {
    setToken('')
    try {
      const response = await fetch(endpoint!, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: value }),
      })
      if (!response.ok) throw new Error('Cannot write token')
      setConfigured((await response.json()).configured === true)
      setMessage(value ? 'Token zapisany.' : 'Token usunięty.')
    } catch {
      setMessage('Nie udało się zmienić tokenu.')
    }
  }

  return (
    <div className="field-type">
      <p>
        {configured === undefined
          ? 'Stan tokenu nieznany'
          : configured
            ? 'Token ustawiony'
            : 'Brak tokenu'}
      </p>
      <label>
        Nowy token
        <input
          type="password"
          autoComplete="new-password"
          value={token}
          onChange={(event) => setToken(event.target.value)}
        />
      </label>
      <button type="button" disabled={!token} onClick={() => void save(token)}>
        Zapisz token
      </button>
      <button type="button" disabled={!configured} onClick={() => void save(null)}>
        Usuń token
      </button>
      <p role="status">{message}</p>
    </div>
  )
}
