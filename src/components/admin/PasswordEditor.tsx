'use client'

import { Button, FieldLabel } from '@payloadcms/ui'
import Link from 'next/link'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { formatPasswordDeadline } from '@/modules/passwords/deadline-format'
import { describeEstimatedDuration } from '@/modules/passwords/estimated-duration'
import {
  getPasswordIssue,
  maximumPasswordLength,
  minimumPasswordLength,
  normalizePassword,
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
  inDrawer = false,
  token,
  userId,
}: {
  mode: 'account' | 'bootstrap' | 'reset'
  initialDisplayName?: string | null
  inDrawer?: boolean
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
  const fieldId = useId()
  const rulesId = fieldId + '-rules'
  const validationId = fieldId + '-validation'
  const confirmationErrorId = fieldId + '-confirmation-error'
  const confirmationInvalid = Boolean(password || confirmation) && password !== confirmation
  const issue = password ? getPasswordIssue(password) : null
  const acceptable = Boolean(
    password && !issue && assessment && assessment.score >= minimumPasswordScore,
  )
  const validationMessage = issue
    ? passwordIssueMessages[issue]
    : assessment && assessment.score < minimumPasswordScore
      ? passwordIssueMessages.weak
      : evaluationFailed
        ? 'Ocena hasła nastąpi podczas zapisu na serwerze.'
        : password && !assessment
          ? 'Sprawdzanie siły hasła…'
          : ''

  useEffect(() => {
    if (!password || password.length > maximumPasswordLength * 8) return
    const candidate = normalizePassword(password)
    if (candidate.length > maximumPasswordLength * 2) return
    let cancelled = false
    const debounce = setTimeout(async () => {
      try {
        const { assessPassword } = await import('@/modules/passwords/strength')
        if (!cancelled) setAssessment(assessPassword(candidate, displayName))
      } catch {
        if (!cancelled) setEvaluationFailed(true)
      }
    }, 500)
    return () => {
      cancelled = true
      clearTimeout(debounce)
    }
  }, [displayName, password])

  function clearAssessment() {
    setAssessment(undefined)
    setEvaluationFailed(false)
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation()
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

  if (success) {
    return (
      <div role="status">
        <p>{success}</p>
        {mode === 'account' ? (
          <Button type="button" buttonStyle="secondary" onClick={() => setSuccess('')}>
            Zmień hasło
          </Button>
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
      <p id={rulesId}>
        Hasło musi mieć od {minimumPasswordLength} do {maximumPasswordLength} znaków i osiągnąć co
        najmniej {minimumPasswordScore} z 4 w ocenie siły. Możesz używać spacji, polskich liter i
        innych znaków Unicode. Wielkie litery, cyfry i znaki specjalne są opcjonalne. Hasło jest
        sprawdzane pod kątem znanych wycieków podczas zapisu.
      </p>
      <div className="wkf-password-credentials">
        <div className={`field-type password${password && !acceptable ? ' error' : ''}`}>
          <FieldLabel label="Nowe hasło" path={fieldId} required />
          <div className="field-type__wrap">
            <input
              id={'field-' + fieldId}
              aria-label="Nowe hasło"
              type="password"
              name="password"
              autoComplete="new-password"
              required
              value={password}
              aria-describedby={rulesId + ' ' + validationId}
              aria-invalid={Boolean(password && !acceptable)}
              data-acceptable={acceptable || undefined}
              onChange={(event) => {
                setPassword(event.target.value)
                clearAssessment()
              }}
            />
          </div>
        </div>
        <PasswordStrengthMeter score={assessment?.score ?? 0} />
        <p
          className="wkf-password-validation"
          id={validationId}
          role="status"
          hidden={!validationMessage}
        >
          {validationMessage}
        </p>
        <div className={`field-type password${confirmationInvalid ? ' error' : ''}`}>
          <FieldLabel label="Powtórz hasło" path={fieldId + '-confirmation'} required />
          <div className="field-type__wrap">
            <input
              id={'field-' + fieldId + '-confirmation'}
              aria-label="Powtórz hasło"
              type="password"
              name="confirm-password"
              autoComplete="new-password"
              required
              value={confirmation}
              aria-invalid={confirmationInvalid}
              aria-describedby={confirmationInvalid ? confirmationErrorId : undefined}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </div>
        </div>
      </div>
      {confirmationInvalid && (
        <p className="wkf-password-confirmation-error" id={confirmationErrorId}>
          {confirmation ? 'Oba wpisy hasła muszą być takie same.' : 'Powtórz nowe hasło.'}
        </p>
      )}
      <PasswordStrengthDetails assessment={assessment} />
      {error && <p role="alert">{error}</p>}
      <Button
        buttonStyle="primary"
        margin={false}
        type="submit"
        disabled={
          submitting ||
          !password ||
          !confirmation ||
          confirmationInvalid ||
          Boolean(issue) ||
          (!assessment && !evaluationFailed) ||
          Boolean(assessment && assessment.score < minimumPasswordScore)
        }
      >
        {submitting ? 'Zapisywanie…' : inDrawer ? 'Zmień hasło' : 'Zapisz hasło'}
      </Button>
    </form>
  )
}

function PasswordStrengthMeter({ score }: { score: number }) {
  return (
    <div
      aria-label={`Ocena siły hasła: ${score} z 4`}
      className="wkf-password-strength-meter"
      role="img"
    >
      {[1, 2, 3, 4].map((level) => (
        <span key={level} aria-hidden="true" data-filled={level <= score || undefined} />
      ))}
    </div>
  )
}

function PasswordStrengthDetails({ assessment }: { assessment?: Assessment }) {
  const patterns = assessment?.patterns.map((pattern) => patternNames[pattern]).filter(Boolean)
  const rows = [
    ['Online z limitem prób', assessment?.times.onlineLimited],
    ['Online bez limitu prób', assessment?.times.onlineUnlimited],
    ['Offline przy wolnym haszowaniu', assessment?.times.offlineSlow],
    ['Offline przy szybkim haszowaniu', assessment?.times.offlineFast],
  ] as const

  return (
    <section className="wkf-password-strength-details">
      <h2>Siła hasła</h2>
      <h3>Rozpoznane wzorce</h3>
      {patterns?.length ? (
        <ul>
          {patterns.map((pattern) => (
            <li key={pattern}>{pattern}</li>
          ))}
        </ul>
      ) : (
        <p>{assessment ? 'Brak rozpoznanych wzorców.' : 'Wpisz hasło, aby zobaczyć wzorce.'}</p>
      )}
      <h3>Orientacyjne czasy odgadnięcia hasła</h3>
      <dl>
        {rows.map(([label, seconds]) => {
          const duration = seconds === undefined ? undefined : describeEstimatedDuration(seconds)
          return (
            <div key={label}>
              <dt>{label}</dt>
              <dd data-duration={duration?.range}>{duration?.label ?? '–'}</dd>
            </div>
          )
        })}
      </dl>
      {assessment?.warning && <p>{assessment.warning}</p>}
      {assessment && assessment.suggestions.length > 0 && (
        <>
          <h3>Zalecenia</h3>
          <ul>
            {assessment.suggestions.map((suggestion) => (
              <li key={suggestion}>{suggestion}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

export function unverifiedPasswordMessage(dueAt: string): string {
  return `Usługa weryfikacji wycieków jest niedostępna. Zmień hasło do ${formatPasswordDeadline(dueAt)}.`
}
