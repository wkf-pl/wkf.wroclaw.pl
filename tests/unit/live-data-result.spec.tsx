// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { LiveDataResult } from '@/app/(frontend)/_components/LiveDataResult'

describe('LiveDataResult button', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(async () => {
    vi.useFakeTimers()
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    await act(async () => {
      root.render(<LiveDataResult handle="test-block" label="Pobierz dane" automatic={false} />)
    })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('stays disabled for 500 ms after a click even when the response arrives immediately', async () => {
    const fetch = vi.fn(async () => Response.json({ value: 12 }))
    vi.stubGlobal('fetch', fetch)
    const button = container.querySelector('button')!

    await act(async () => {
      button.click()
      button.click()
    })
    expect(container.querySelector('[role="status"]')?.textContent).toBe('12')
    expect(button.disabled).toBe(true)
    await act(async () => vi.advanceTimersByTimeAsync(499))
    expect(button.disabled).toBe(true)
    await act(async () => button.click())
    expect(fetch).toHaveBeenCalledTimes(1)

    await act(async () => vi.advanceTimersByTimeAsync(1))
    expect(button.disabled).toBe(false)
    await act(async () => button.click())
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('stays disabled while a request takes longer than the click cooldown', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) =>
            setTimeout(() => resolve(Response.json({ value: 12 })), 550),
          ),
      ),
    )
    const button = container.querySelector('button')!

    await act(async () => button.click())
    await act(async () => vi.advanceTimersByTimeAsync(500))
    expect(button.disabled).toBe(true)

    await act(async () => vi.advanceTimersByTimeAsync(50))
    expect(button.disabled).toBe(false)
  })
})
