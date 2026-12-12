import { createHash, randomUUID } from 'node:crypto'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'

const firstPassword = 'þĄ7qp-J7fL-gUfS-I8Xm'
const replacementPassword = 'pMKE_7dhM_By2q_XX4z'
const laterPassword = 'qjMW-V7Wc-FsX2-bvXr'
const email = `password-policy-${randomUUID()}@example.invalid`
let payload: Payload
let adminToken: string
let accountId: number
let adminId: number
let mailToken: string
let userToken: string

function api(path: string, method: 'GET' | 'POST' | 'PATCH', data?: object, token?: string) {
  const headers = new Headers()
  if (data) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', 'JWT ' + token)
  return handleEndpoints({
    config,
    request: new Request('http://localhost/api/users/' + path, {
      method,
      headers,
      body: data ? JSON.stringify(data) : undefined,
    }),
  })
}

beforeAll(async () => {
  payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'roles',
    where: { key: { equals: 'administrator' } },
  })
  const adminEmail = `password-admin-${randomUUID()}@example.invalid`
  const admin = await payload.create({
    collection: 'users',
    data: {
      email: adminEmail,
      displayName: adminEmail,
      password: randomUUID(),
      roles: [docs[0].id],
    },
  })
  adminId = admin.id
  const login = await api('login', 'POST', { email: admin.email, password: 'bad' })
  expect(login.ok).toBe(false)
  const saved = await payload.update({
    collection: 'users',
    id: adminId,
    data: { password: firstPassword },
  })
  expect(saved.passwordPolicyVersion).toBe(1)
  const authenticated = await api('login', 'POST', { email: adminEmail, password: firstPassword })
  expect(authenticated.status).toBe(200)
  ;({ token: adminToken } = await authenticated.json())
}, 20_000)

afterAll(async () => {
  vi.restoreAllMocks()
  if (accountId) await payload.delete({ collection: 'users', id: accountId })
  if (adminId) await payload.delete({ collection: 'users', id: adminId })
})

describe('password lifecycle', () => {
  it('creates a pending account, reports SMTP failure and resends a safe invitation', async () => {
    const send = vi.spyOn(payload, 'sendEmail')
    send.mockRejectedValueOnce(new Error('SMTP failure'))
    const rejected = await api('invite', 'POST', { email, displayName: email })
    expect(rejected.status).toBe(403)

    const result = await api('invite', 'POST', { email, displayName: email }, adminToken)
    expect(result.status).toBe(201)
    const account = await result.json()
    expect(account.sent).toBe(false)
    accountId = account.id
    expect((await payload.findByID({ collection: 'users', id: accountId })).invitationPending).toBe(
      true,
    )

    const pendingPassword = await api(
      String(accountId),
      'PATCH',
      { password: replacementPassword },
      adminToken,
    )
    expect(pendingPassword.status).toBe(409)

    send.mockImplementationOnce(async ({ text }) => {
      mailToken = String(text).match(/invite-[a-f0-9]{64}/u)?.[0] ?? ''
      return {}
    })
    const resend = await api('resend-invitation', 'POST', { id: accountId }, adminToken)
    expect(await resend.json()).toEqual({ sent: true })
    expect(mailToken).toBeTruthy()
    send.mockRestore()
  }, 20_000)

  it('rejects repeated characters and consumes the invitation once across concurrent requests', async () => {
    const weak = await api('reset-password', 'POST', {
      token: mailToken,
      password: '1'.repeat(128),
    })
    expect(weak.status).toBe(400)

    const suffix = createHash('sha1').update(firstPassword).digest('hex').toUpperCase().slice(5)
    const breach = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(suffix + ':2\n'))
    try {
      const known = await api('reset-password', 'POST', {
        token: mailToken,
        password: firstPassword,
      })
      expect(known.status).toBe(400)
      expect(await known.text()).toContain('bazie wycieków')
    } finally {
      breach.mockRestore()
    }

    const results = await Promise.all([
      api('reset-password', 'POST', { token: mailToken, password: firstPassword }),
      api('reset-password', 'POST', { token: mailToken, password: firstPassword }),
    ])
    expect(results.map(({ status }) => status).sort()).toEqual([200, 403])
    const success = results.find(({ ok }) => ok)
    expect(success).toBeDefined()
    ;({ token: userToken } = await success!.json())
    const activated = await payload.findByID({ collection: 'users', id: accountId })
    expect(activated).toMatchObject({ invitationPending: false, passwordPolicyVersion: 1 })
    const login = await api('login', 'POST', { email, password: firstPassword.normalize('NFD') })
    expect(login.status).toBe(200)
    const { token: secondSession } = await login.json()
    expect((await api('refresh-token', 'POST', undefined, secondSession)).status).toBe(200)
    expect((await api('logout', 'POST', undefined, secondSession)).status).toBe(200)
    expect((await api('password-status', 'GET', undefined, secondSession)).status).toBe(401)
  }, 20_000)

  it('allows only administrators to unlock accounts and change another account password', async () => {
    const target = await payload.findByID({ collection: 'users', id: accountId, depth: 0 })
    const administrator = await payload.findByID({ collection: 'users', id: adminId, depth: 0 })
    expect((await api('unlock', 'POST', { email: target.email }, userToken)).status).toBe(403)
    expect(
      (await api(String(adminId), 'PATCH', { password: replacementPassword }, userToken)).status,
    ).toBe(403)
    await api(String(accountId), 'PATCH', { roles: administrator.roles }, userToken)
    expect(
      (await payload.findByID({ collection: 'users', id: accountId, depth: 0 })).roles,
    ).toEqual(target.roles)

    await payload.db.updateOne({
      collection: 'users',
      id: accountId,
      data: { loginAttempts: 5, lockUntil: new Date(Date.now() + 60_000).toISOString() },
    })
    expect((await api('unlock', 'POST', { email: target.email }, adminToken)).status).toBe(200)
    expect(
      await payload.findByID({ collection: 'users', id: accountId, showHiddenFields: true }),
    ).toMatchObject({ loginAttempts: 0, lockUntil: null })
    expect(
      (await api(String(accountId), 'PATCH', { password: laterPassword }, adminToken)).status,
    ).toBe(200)
    expect((await api('password-status', 'GET', undefined, userToken)).status).toBe(401)
    const authenticated = await api('login', 'POST', { email, password: laterPassword })
    expect(authenticated.status).toBe(200)
    const { token } = await authenticated.json()
    expect((await api(String(accountId), 'PATCH', { password: firstPassword }, token)).status).toBe(
      200,
    )
    userToken = token
  }, 20_000)

  it('creates an audited deadline, rejects old sessions and uses the recovery route during an outage', async () => {
    const unauthorized = await api(
      'require-password-change',
      'POST',
      { ids: [adminId], dueAt: null },
      userToken,
    )
    expect(unauthorized.status).toBe(403)

    const scheduledDeadline = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    const scheduled = await api(
      'require-password-change',
      'POST',
      { allMatching: { where: { email: { equals: email } } }, dueAt: scheduledDeadline },
      adminToken,
    )
    expect(scheduled.status).toBe(200)
    const pending = await api('password-status', 'GET', undefined, userToken)
    expect(await pending.json()).toMatchObject({ dueAt: scheduledDeadline })

    const forced = await api(
      'require-password-change',
      'POST',
      { ids: [accountId], dueAt: null },
      adminToken,
    )
    expect(forced.status).toBe(200)
    expect((await api('password-status', 'GET', undefined, userToken)).status).toBe(401)
    const oldLogin = await api('login', 'POST', { email, password: firstPassword })
    expect(oldLogin.status).toBe(403)
    const { docs } = await payload.find({
      collection: 'password-policy-audit',
      where: { actorId: { equals: String(adminId) } },
    })
    expect(docs[0].accountIds).toEqual([accountId])

    const generateToken = () =>
      payload.forgotPassword({
        collection: 'users',
        data: { email },
        disableEmail: true,
      })
    const token = await generateToken()
    const beforeFallback = Date.now()
    const originalFetch = globalThis.fetch
    const outage = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      if (String(input).startsWith('https://api.pwnedpasswords.com/')) {
        return Promise.resolve(new Response('', { status: 503 }))
      }
      return originalFetch(input, init)
    })
    try {
      const fallback = await api('reset-password', 'POST', { token, password: replacementPassword })
      expect(fallback.status).toBe(200)
      const { user, token: fallbackSession } = await fallback.json()
      expect(Date.parse(user.passwordBreachCheckDueAt)).toBeGreaterThanOrEqual(
        beforeFallback + 30 * 86_400_000,
      )
      expect((await api('password-status', 'GET', undefined, fallbackSession)).status).toBe(200)

      await payload.db.updateOne({
        collection: 'users',
        id: accountId,
        data: { passwordBreachCheckDueAt: new Date(Date.now() - 1_000).toISOString() },
      })
      expect((await api('password-status', 'GET', undefined, fallbackSession)).status).toBe(401)
      const anotherToken = await generateToken()
      expect(
        (
          await api('reset-password', 'POST', {
            token: anotherToken,
            password: replacementPassword,
          })
        ).status,
      ).toBe(400)
      expect(
        (await api('reset-password', 'POST', { token: anotherToken, password: laterPassword }))
          .status,
      ).toBe(200)
    } finally {
      outage.mockRestore()
    }
  }, 20_000)
})
