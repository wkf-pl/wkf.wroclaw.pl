import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import { createHash, pbkdf2, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import {
  APIError,
  type CollectionBeforeOperationHook,
  type CollectionBeforeChangeHook,
  type PayloadRequest,
} from 'payload'
import type { User } from '@/payload-types'
import { isAdministrator } from '@/modules/membership/role-access'
import { checkPwnedPassword } from './breach-check'
import {
  getPasswordIssue,
  minimumPasswordScore,
  normalizePassword,
  passwordChangeGraceMilliseconds,
  passwordIssueMessages,
  passwordPolicyVersion,
  type PasswordIssue,
} from './rules'
import { assessPassword } from './strength'

type PasswordState = {
  invitationPending?: boolean | null
  passwordPolicyVersion?: number | null
  passwordChangeRequiredAt?: string | null
  passwordBreachCheckDueAt?: string | null
}

type PasswordAccount = PasswordState & {
  id: number
  email?: string | null
  displayName?: string | null
  hash?: string | null
  salt?: string | null
  resetPasswordToken?: string | null
  resetPasswordExpiration?: string | null
  sessions?: { id: string; createdAt?: string | null; expiresAt: string }[] | null
}

export const invitationRequests = new WeakSet<PayloadRequest>()
const bootstrapRequests = new WeakSet<PayloadRequest>()
const changedPasswords = new WeakMap<PayloadRequest, PasswordState>()
const deriveKey = promisify(pbkdf2)

export function getPasswordDeadline(account: PasswordState): string | null {
  const deadlines = [account.passwordChangeRequiredAt, account.passwordBreachCheckDueAt]
  return deadlines.filter((deadline): deadline is string => Boolean(deadline)).sort()[0] ?? null
}

export function canUsePasswordAccount(account: PasswordState, now = Date.now()): boolean {
  const deadline = getPasswordDeadline(account)
  return !account.invitationPending && (!deadline || Date.parse(deadline) > now)
}

export function requireUsablePasswordAccount(account: PasswordAccount): void {
  if (!canUsePasswordAccount(account)) {
    throw new APIError('Ustaw nowe hasło przez „Nie pamiętasz hasła?” na stronie logowania.', 403)
  }
}

export function storedPasswordToken(token: string): string {
  return token.startsWith('invite-') ? createHash('sha256').update(token).digest('hex') : token
}

export async function lockPasswordAccount(req: PayloadRequest, id: number | string): Promise<void> {
  const transaction = await req.transactionID
  const database = req.payload.db as unknown as PostgresAdapter
  const session = transaction && database.sessions[transaction]
  if (!session) throw new APIError('Nie można zapisać zmiany hasła bez transakcji.', 500)
  await session.db.execute(sql`SELECT id FROM users WHERE id = ${id} FOR UPDATE`)
}

export async function findPasswordAccount(req: PayloadRequest, id: number | string) {
  return (await req.payload.db.findOne({
    collection: 'users',
    req,
    where: { id: { equals: id } },
  })) as PasswordAccount | null
}

export async function findPasswordTokenAccount(req: PayloadRequest, token: string) {
  if (!/^(?:invite-[a-f0-9]{64}|[a-f0-9]{40})$/u.test(token)) return null
  return (await req.payload.db.findOne({
    collection: 'users',
    req,
    where: {
      resetPasswordExpiration: { greater_than: new Date().toISOString() },
      resetPasswordToken: { equals: storedPasswordToken(token) },
    },
  })) as PasswordAccount | null
}

function rejectPassword(issue: PasswordIssue): never {
  throw new APIError(passwordIssueMessages[issue], 400)
}

async function isCurrentPassword(password: string, account: PasswordAccount): Promise<boolean> {
  if (!account.hash || !account.salt) return false
  const prefix = 'pbkdf2-sha256-v1:'
  const isCurrentHash = account.hash.startsWith(prefix)
  const expected = isCurrentHash ? account.hash.slice(prefix.length) : account.hash
  const hash = await deriveKey(
    password,
    account.salt,
    isCurrentHash ? 600_000 : 25_000,
    isCurrentHash ? 32 : 512,
    'sha256',
  )
  const expectedHash = Buffer.from(expected, 'hex')
  return hash.length === expectedHash.length && timingSafeEqual(hash, expectedHash)
}

async function preparePassword(
  password: unknown,
  displayName?: string | null,
  account?: PasswordAccount,
) {
  if (typeof password !== 'string') rejectPassword('length')
  const issue = getPasswordIssue(password)
  if (issue) rejectPassword(issue)

  const normalized = normalizePassword(password)
  if (assessPassword(normalized, displayName).score < minimumPasswordScore) rejectPassword('weak')
  if (
    account &&
    !account.invitationPending &&
    ((await isCurrentPassword(normalized, account)) ||
      (!account.passwordPolicyVersion &&
        normalized !== password &&
        (await isCurrentPassword(password, account))))
  ) {
    rejectPassword('unchanged')
  }

  const breachStatus = await checkPwnedPassword(normalized)
  if (breachStatus === 'found') rejectPassword('exposed')

  return {
    password: normalized,
    state: {
      invitationPending: false,
      passwordPolicyVersion,
      passwordChangeRequiredAt: null,
      passwordBreachCheckDueAt:
        breachStatus === 'unavailable'
          ? new Date(Date.now() + passwordChangeGraceMilliseconds).toISOString()
          : null,
    } satisfies PasswordState,
  }
}

export const protectPasswordWrites: CollectionBeforeOperationHook<'users'> = async ({
  args,
  operation,
  req,
}) => {
  if (operation === 'create') {
    changedPasswords.delete(req)
    if (invitationRequests.has(req)) return
    if (!bootstrapRequests.has(req) && req.payloadAPI !== 'local') {
      throw new APIError('Nowe konta tworzy Administrator przez zaproszenie.', 403)
    }
    const prepared = await preparePassword(args.data.password, args.data.displayName)
    changedPasswords.set(req, prepared.state)
    args.data.password = prepared.password
    return
  }

  if (operation !== 'update' || !args.data) return
  changedPasswords.delete(req)
  const id =
    'id' in args && (typeof args.id === 'number' || typeof args.id === 'string')
      ? args.id
      : undefined
  if (!id && args.data.email !== undefined) {
    throw new APIError('Adres e-mail można zmienić tylko na jednym koncie naraz.', 400)
  }
  if (args.data.password === undefined) {
    if (id && args.data.email !== undefined) await lockPasswordAccount(req, id)
    return
  }
  const isOwner = req.user?.collection === 'users' && String(req.user.id) === String(id)
  const isInternalUpdate = !req.user && req.payloadAPI === 'local'
  if (!id || (!isOwner && !isInternalUpdate && !(await isAdministrator(req)))) {
    throw new APIError('Hasło może zmienić właściciel konta lub Administrator.', 403)
  }
  await lockPasswordAccount(req, id)
  const account = await findPasswordAccount(req, id)
  if (!account) throw new APIError('Konto nie istnieje.', 404)
  if (account.invitationPending) {
    throw new APIError('Konto oczekuje na aktywację za pomocą zaproszenia.', 409)
  }
  const prepared = await preparePassword(
    args.data.password,
    typeof args.data.displayName === 'string' ? args.data.displayName : account.displayName,
    account,
  )
  changedPasswords.set(req, prepared.state)
  args.data.password = prepared.password
}

export const storePasswordState: CollectionBeforeChangeHook<User> = ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  if (operation === 'create' && invitationRequests.has(req)) {
    return { ...data, invitationPending: true }
  }

  const state = changedPasswords.get(req)
  changedPasswords.delete(req)
  const emailChanged =
    operation === 'update' &&
    typeof data.email === 'string' &&
    typeof originalDoc?.email === 'string' &&
    data.email.toLowerCase().trim() !== originalDoc.email.toLowerCase().trim()
  if (state || emailChanged) {
    return { ...data, ...state, resetPasswordToken: null, resetPasswordExpiration: null }
  }
  return data
}

export const passwordPolicyBridge = {
  async markBootstrap(req: PayloadRequest) {
    const transaction = await req.transactionID
    const session =
      transaction && (req.payload.db as unknown as PostgresAdapter).sessions[transaction]
    if (!session) throw new APIError('Nie można utworzyć konta bez transakcji.', 500)
    await session.db.execute(sql`SELECT pg_advisory_xact_lock(827203, 1)`)
    bootstrapRequests.add(req)
  },
  lock: lockPasswordAccount,
  canUse: canUsePasswordAccount,
  requireUsable: requireUsablePasswordAccount,
  normalizeForLogin(password: string, user: PasswordState) {
    return user.passwordPolicyVersion ? normalizePassword(password) : password
  },
  storedToken: storedPasswordToken,
  async prepareReset(user: PasswordAccount, password: string) {
    return preparePassword(password, user.displayName, user)
  },
}
