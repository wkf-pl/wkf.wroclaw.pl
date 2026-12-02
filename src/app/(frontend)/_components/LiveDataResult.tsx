'use client'

import { useEffect, useRef, useState } from 'react'

type Result =
  { status: 'idle' | 'loading' | 'error' } | { status: 'ready'; value: string | number | boolean }

async function fetchResult(handle: string, signal: AbortSignal): Promise<Result> {
  try {
    const response = await fetch('/api/live-data?block=' + encodeURIComponent(handle), { signal })
    if (!response.ok) return { status: 'error' }
    const data: { value: string | number | boolean } = await response.json()
    return { status: 'ready', value: data.value }
  } catch {
    return { status: 'error' }
  }
}

export function LiveDataResult({
  handle,
  automatic,
  label,
  message,
}: {
  handle: string
  automatic: boolean
  label: string
  message?: string | null
}) {
  const [result, setResult] = useState<Result>({ status: automatic ? 'loading' : 'idle' })
  const [coolingDown, setCoolingDown] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const cooldown = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      controller.current?.abort()
      if (cooldown.current !== null) clearTimeout(cooldown.current)
    }
  }, [])

  useEffect(() => {
    if (!automatic) return
    const pending = new AbortController()
    void fetchResult(handle, pending.signal).then((next) => {
      if (!pending.signal.aborted) setResult(next)
    })
    return () => pending.abort()
  }, [handle, automatic])

  return (
    <div className="liveData">
      {!automatic && (
        <button
          className="presentedLink presentedLink--primaryButton"
          type="button"
          disabled={coolingDown || result.status === 'loading'}
          onClick={() => {
            if (controller.current || cooldown.current !== null) return

            const pending = new AbortController()
            controller.current = pending
            setResult({ status: 'loading' })
            setCoolingDown(true)
            cooldown.current = setTimeout(() => {
              cooldown.current = null
              setCoolingDown(false)
            }, 500)
            void fetchResult(handle, pending.signal).then((next) => {
              if (pending.signal.aborted) return
              controller.current = null
              setResult(next)
            })
          }}
        >
          {label}
        </button>
      )}
      <p role="status">
        {result.status === 'loading' && 'Pobieranie danych…'}
        {result.status === 'error' && 'Dane chwilowo niedostępne.'}
        {result.status === 'ready' &&
          (message || '{value}').replaceAll('{value}', () =>
            result.value === true ? 'Tak' : result.value === false ? 'Nie' : String(result.value),
          )}
      </p>
    </div>
  )
}
