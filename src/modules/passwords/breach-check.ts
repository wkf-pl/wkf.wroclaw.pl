import { createHash } from 'node:crypto'

export type BreachCheckResult = 'clear' | 'found' | 'unavailable'

export async function checkPwnedPassword(
  password: string,
  request: typeof fetch = fetch,
): Promise<BreachCheckResult> {
  const digest = createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase()
  const prefix = digest.slice(0, 5)
  const suffix = digest.slice(5)

  try {
    const response = await request(`https://api.pwnedpasswords.com/range/${prefix}`, {
      cache: 'no-store',
      headers: { 'Add-Padding': 'true' },
      redirect: 'error',
      signal: AbortSignal.timeout(2_000),
    })
    if (!response.ok) return 'unavailable'

    const hashes = (await response.text()).trim().split(/\r?\n/u)
    let found = false
    for (const hash of hashes) {
      const match = /^([0-9A-F]{35}):(\d+)$/u.exec(hash)
      if (!match) return 'unavailable'
      if (match[1] === suffix && Number(match[2]) > 0) found = true
    }
    return found ? 'found' : 'clear'
  } catch {
    return 'unavailable'
  }
}
