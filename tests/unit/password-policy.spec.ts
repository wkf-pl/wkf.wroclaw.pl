import { ZxcvbnFactory } from '@zxcvbn-ts/core'
import { describe, expect, it, vi } from 'vitest'

import { checkPwnedPassword } from '@/modules/passwords/breach-check'
import { getPasswordIssue, normalizePassword } from '@/modules/passwords/rules'
import { assessPassword } from '@/modules/passwords/strength'

describe('password policy', () => {
  it('counts Unicode code points after NFC normalization and allows spaces', () => {
    expect(normalizePassword('a\u0328')).toBe('ą')
    expect(getPasswordIssue('😀'.repeat(13) + ' ')).toBe('length')
    expect(getPasswordIssue('😀'.repeat(14) + ' ')).toBeNull()
    expect(getPasswordIssue('😀'.repeat(127) + ' ')).toBeNull()
    expect(getPasswordIssue('😀'.repeat(128) + ' ')).toBe('length')
  })

  it('rejects whole repeated patterns', () => {
    expect(getPasswordIssue('1'.repeat(128))).toBe('repeat')
    expect(getPasswordIssue('abc'.repeat(5))).toBe('repeat')
    expect(getPasswordIssue('123'.repeat(5) + 'x')).toBeNull()
  })

  it('accepts a sufficiently strong passphrase without uppercase letters, digits or symbols', () => {
    const password = 'kwarc młyn watra ryś obłok ponton'
    expect(getPasswordIssue(password)).toBeNull()
    expect(assessPassword(password).score).toBeGreaterThanOrEqual(3)
  })

  it('uses account context and returns a display-safe projection', () => {
    const password = 'MulderJonesBarnaby'
    const check = vi.spyOn(ZxcvbnFactory.prototype, 'check')
    try {
      const result = assessPassword(password, password)
      expect(check).toHaveBeenCalledExactlyOnceWith(password, [
        'Wrocławski Klub Fantastyki',
        'WKF',
        'wrocław',
        'wroclaw',
        'gmail.com',
        password,
      ])
      expect(result.score).toBeLessThan(3)
      expect(result.patterns).toContain('dictionary')
      expect(JSON.stringify(result)).not.toContain(password)
      expect(result).not.toHaveProperty('sequence')
      expect(result).not.toHaveProperty('password')
    } finally {
      check.mockRestore()
    }
  })
})

describe('Pwned Passwords', () => {
  const request = (count: number) =>
    vi.fn<typeof fetch>(
      async () => new Response(`1E4C9B93F3F0682250B6CF8331B7EE68FD8:${count}\r\n`),
    )

  it('requests only the SHA-1 prefix with padding and distinguishes hits from padding', async () => {
    const fetchRange = request(42)
    await expect(checkPwnedPassword('password', fetchRange)).resolves.toBe('found')
    expect(fetchRange).toHaveBeenCalledWith(
      'https://api.pwnedpasswords.com/range/5BAA6',
      expect.objectContaining({ headers: { 'Add-Padding': 'true' } }),
    )
    await expect(checkPwnedPassword('password', request(0))).resolves.toBe('clear')
  })

  it('treats a failed request and malformed responses as unavailable', async () => {
    await expect(
      checkPwnedPassword(
        'password',
        vi.fn(async () => new Response('bad')),
      ),
    ).resolves.toBe('unavailable')
    await expect(
      checkPwnedPassword(
        'password',
        vi.fn(async () => new Response('', { status: 503 })),
      ),
    ).resolves.toBe('unavailable')
  })
})
