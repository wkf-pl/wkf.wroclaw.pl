'use client'

import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import {
  getPasswordIssue,
  minimumPasswordScore,
  passwordIssueMessages,
} from '@/modules/passwords/rules'

type Assessment = ReturnType<typeof import('@/modules/passwords/strength').assessPassword>

const patternNames: Record<string, string> = {
  date: 'data',
  dictionary: 'słowo lub dane konta',
  regex: 'przewidywalny wzorzec',
  repeat: 'powtórzenia',
  sequence: 'sekwencja znaków',
  spatial: 'układ klawiszy',
}

export function PasswordEditor({
  mode,
  initialDisplayName,
  token,
  userId,
}: {
  mode: 'account' | 'bootstrap' | 'reset'
  initialDisplayName?: string | null
  token?: string
  userId?: string | number
}) {
  const [email, setEmail] = useState('')
  const [displayName, setDisplayName] = useState(initialDisplayName ?? '')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [assessment, setAssessment] = useState<Assessment>()
  const [evaluationFailed, setEvaluationFailed] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const issue = password ? getPasswordIssue(password) : null

  useEffect(() => {
    if (!password || issue) return
    let cancelled = false
    const debounce = setTimeout(async () => {
      try {
        const { assessPassword } = await import('@/modules/passwords/strength')
        if (!cancelled) setAssessment(assessPassword(password, displayName))
      } catch {
        if (!cancelled) setEvaluationFailed(true)
      }
    }, 500)
    return () => {
      cancelled = true
      clearTimeout(debounce)
    }
  }, [displayName, issue, password])

  function clearAssessment() {
    setAssessment(undefined)
    setEvaluationFailed(false)
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setError('')
    if (password !== confirmation) {
      setError('Oba wpisy hasła muszą być takie same.')
      return
    }
    const currentIssue = getPasswordIssue(password)
    if (currentIssue || (assessment && assessment.score < minimumPasswordScore)) {
      setError(passwordIssueMessages[currentIssue ?? 'weak'])
      return
    }

    setSubmitting(true)
    const endpoint =
      mode === 'account'
        ? '/api/users/' + userId
        : mode === 'bootstrap'
          ? '/api/users/first-register'
          : '/api/users/reset-password'
    const body =
      mode === 'bootstrap'
        ? { password, email, displayName }
        : mode === 'reset'
          ? { password, token }
          : { password }
    try {
      const response = await fetch(endpoint, {
        credentials: 'same-origin',
        method: mode === 'account' ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const result = (await response.json()) as {
        message?: string
        errors?: { message?: string }[]
        doc?: { passwordBreachCheckDueAt?: string }
        user?: { passwordBreachCheckDueAt?: string }
      }
      if (!response.ok) {
        setError(
          mode === 'reset' && response.status === 403
            ? 'Link jest nieważny lub wygasł. Poproś o nowy link.'
            : (result.errors?.[0]?.message ?? result.message ?? 'Nie udało się zapisać hasła.'),
        )
        return
      }
      setPassword('')
      setConfirmation('')
      clearAssessment()
      const dueAt = (result.doc ?? result.user)?.passwordBreachCheckDueAt
      setSuccess(dueAt ? unverifiedPasswordMessage(dueAt) : 'Hasło zostało zapisane.')
      window.dispatchEvent(new Event('wkf-password-updated'))
    } catch {
      setError('Nie udało się połączyć z serwerem. Spróbuj ponownie.')
    } finally {
      setSubmitting(false)
    }
  }

  const details = assessment?.patterns.map((pattern) => patternNames[pattern]).filter(Boolean)

  if (success) {
    return (
      <div role="status">
        <p>{success}</p>
        {mode === 'account' ? (
          <button type="button" className="btn btn--style-secondary" onClick={() => setSuccess('')}>
            Zmień hasło
          </button>
        ) : (
          <Link className="btn btn--style-primary" href="/admin" prefetch={false}>
            Przejdź do panelu
          </Link>
        )}
      </div>
    )
  }

  return (
    <form className="wkf-password-form" onSubmit={submit}>
      {mode === 'bootstrap' && (
        <>
          <label>
            Adres e-mail
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label>
            Nazwa wyświetlana
            <input
              name="displayName"
              required
              value={displayName}
              onChange={(event) => {
                setDisplayName(event.target.value)
                clearAssessment()
              }}
            />
          </label>
        </>
      )}
      <label>
        Nowe hasło
        <input
          type="password"
          name="password"
          autoComplete="new-password"
          required
          value={password}
          aria-describedby="wkf-password-rules"
          onChange={(event) => {
            setPassword(event.target.value)
            clearAssessment()
          }}
        />
      </label>
      <p id="wkf-password-rules">
        Użyj od 15 do 128 znaków. Wymagana siła hasła to co najmniej 3 z 4.
      </p>
      {issue && <p role="status">{passwordIssueMessages[issue]}</p>}
      {evaluationFailed && <p role="status">Ocena hasła nastąpi podczas zapisu na serwerze.</p>}
      {assessment && (
        <div role="status">
          <p>
            Siła hasła: <strong>{assessment.score} z 4</strong>
          </p>
          {assessment.warning && <p>{assessment.warning}</p>}
          {assessment.suggestions.length > 0 && (
            <ul>
              {assessment.suggestions.map((suggestion) => (
                <li key={suggestion}>{suggestion}</li>
              ))}
            </ul>
          )}
          {details && details.length > 0 && <p>Rozpoznane wzorce: {details.join(', ')}</p>}
          <details>
            <summary>Orientacyjne czasy odgadnięcia hasła</summary>
            <dl>
              <dt>Online z limitem prób</dt>
              <dd>{assessment.times.onlineLimited}</dd>
              <dt>Online bez limitu prób</dt>
              <dd>{assessment.times.onlineUnlimited}</dd>
              <dt>Offline przy wolnym haszowaniu</dt>
              <dd>{assessment.times.offlineSlow}</dd>
              <dt>Offline przy szybkim haszowaniu</dt>
              <dd>{assessment.times.offlineFast}</dd>
            </dl>
          </details>
        </div>
      )}
      <label>
        Powtórz hasło
        <input
          type="password"
          name="confirm-password"
          autoComplete="new-password"
          required
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button
        className="btn btn--style-primary"
        type="submit"
        disabled={
          submitting ||
          Boolean(issue) ||
          (Boolean(password) && !assessment && !evaluationFailed) ||
          Boolean(assessment && assessment.score < minimumPasswordScore)
        }
      >
        {submitting ? 'Zapisywanie…' : 'Zapisz hasło'}
      </button>
    </form>
  )
}

export function formatPasswordDeadline(dueAt: string): string {
  return new Intl.DateTimeFormat('pl-PL', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Warsaw',
  }).format(new Date(dueAt))
}

export function unverifiedPasswordMessage(dueAt: string): string {
  return `Usługa weryfikacji wycieków jest niedostępna. Zmień hasło do ${formatPasswordDeadline(dueAt)}.`
}
