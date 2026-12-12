import { randomBytes } from 'node:crypto'
import {
  addDataAndFileToRequest,
  APIError,
  commitTransaction,
  initTransaction,
  killTransaction,
  type Endpoint,
  type PayloadRequest,
  type Where,
} from 'payload'
import { mergeListSearchAndWhere } from 'payload/shared'
import { isAdministrator } from '@/modules/membership/role-access'
import {
  findPasswordAccount,
  getPasswordDeadline,
  invitationRequests,
  lockPasswordAccount,
  storedPasswordToken,
} from './account-state'
import { formatPasswordDeadline } from './deadline-format'
import { passwordChangeGraceMilliseconds } from './rules'

const invitationLifetimeHours = 24

function json(value: object, status = 200): Response {
  return Response.json(value, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  })
}

async function requireAdministrator(req: PayloadRequest): Promise<void> {
  if (!req.user || !(await isAdministrator(req))) throw new APIError('Brak uprawnień.', 403)
}

function positiveId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

async function sendInvitation(req: PayloadRequest, id: number): Promise<boolean> {
  const origin = req.payload.config.serverURL || new URL(req.url ?? '').origin
  const token = 'invite-' + randomBytes(32).toString('hex')
  const link = new URL(
    `${req.payload.config.routes.admin}${req.payload.config.admin.routes.reset}/${token}`,
    origin,
  ).toString()

  const started = await initTransaction(req)
  let email: string
  let expiresAt: string
  try {
    await lockPasswordAccount(req, id)
    const currentAccount = await findPasswordAccount(req, id)
    if (!currentAccount?.invitationPending || !currentAccount.email) {
      throw new APIError('Konto nie oczekuje na aktywację.', 409)
    }
    email = currentAccount.email
    expiresAt = new Date(Date.now() + invitationLifetimeHours * 60 * 60 * 1_000).toISOString()
    await req.payload.db.updateOne({
      collection: 'users',
      id,
      req,
      data: {
        resetPasswordToken: storedPasswordToken(token),
        resetPasswordExpiration: expiresAt,
      },
    })
    if (started) await commitTransaction(req)
  } catch (error) {
    if (started) await killTransaction(req)
    throw error
  }

  try {
    await req.payload.sendEmail({
      to: email,
      subject: 'Zaproszenie do panelu Wrocławskiego Klubu Fantastyki',
      text: `Ustaw hasło do swojego konta WKF.\n\n${link}\n\nLink jest ważny przez ${invitationLifetimeHours} godziny, do ${formatPasswordDeadline(expiresAt)} (czasu polskiego).`,
    })
    return true
  } catch {
    req.payload.logger.warn({ msg: 'WKF account invitation email failed', accountId: id })
    return false
  }
}

const invite: Endpoint = {
  path: '/invite',
  method: 'post',
  async handler(req) {
    await requireAdministrator(req)
    await addDataAndFileToRequest(req)
    const { email, displayName, roles } = req.data ?? {}
    if (typeof email !== 'string' || typeof displayName !== 'string') {
      throw new APIError('Podaj adres e-mail i nazwę wyświetlaną.', 400)
    }

    invitationRequests.add(req)
    try {
      const account = await req.payload.create({
        collection: 'users',
        req,
        overrideAccess: false,
        data: {
          email,
          displayName,
          roles: Array.isArray(roles) ? roles.filter(positiveId) : [],
          password: randomBytes(48).toString('base64url'),
        },
      })
      return json({ id: account.id, sent: await sendInvitation(req, account.id) }, 201)
    } finally {
      invitationRequests.delete(req)
    }
  },
}

const resendInvitation: Endpoint = {
  path: '/resend-invitation',
  method: 'post',
  async handler(req) {
    await requireAdministrator(req)
    await addDataAndFileToRequest(req)
    const id = req.data?.id
    if (!positiveId(id)) throw new APIError('Wybierz konto użytkownika.', 400)
    return json({ sent: await sendInvitation(req, id) })
  },
}

const requirePasswordChange: Endpoint = {
  path: '/require-password-change',
  method: 'post',
  async handler(req) {
    await requireAdministrator(req)
    await addDataAndFileToRequest(req)
    const { ids, dueAt, legacy, allMatching } = req.data ?? {}
    const matchingSelection = allMatching as { where?: Where; search?: string } | undefined
    if (
      allMatching !== undefined &&
      (!allMatching ||
        typeof allMatching !== 'object' ||
        Array.isArray(allMatching) ||
        (matchingSelection?.where !== undefined &&
          (!matchingSelection.where ||
            typeof matchingSelection.where !== 'object' ||
            Array.isArray(matchingSelection.where))) ||
        (matchingSelection?.search !== undefined && typeof matchingSelection.search !== 'string'))
    ) {
      throw new APIError('Nieprawidłowy filtr zaznaczonych kont.', 400)
    }
    if (
      !matchingSelection &&
      legacy !== true &&
      (!Array.isArray(ids) || !ids.length || !ids.every(positiveId))
    ) {
      throw new APIError('Wybierz przynajmniej jedno konto.', 400)
    }
    const now = new Date()
    const due =
      legacy === true
        ? new Date(now.getTime() + passwordChangeGraceMilliseconds)
        : dueAt === null
          ? now
          : new Date(typeof dueAt === 'string' ? dueAt : Number.NaN)
    if (!Number.isFinite(due.getTime()) || due < now) {
      throw new APIError('Podaj przyszły termin albo wybierz zmianę natychmiastową.', 400)
    }
    const accountIds: number[] =
      legacy === true
        ? (
            await req.payload.find({
              collection: 'users',
              depth: 0,
              pagination: false,
              select: {},
              req,
              where: {
                and: [
                  { passwordPolicyVersion: { exists: false } },
                  {
                    or: [
                      { invitationPending: { exists: false } },
                      { invitationPending: { equals: false } },
                    ],
                  },
                ],
              },
            })
          ).docs.map(({ id }) => id)
        : matchingSelection
          ? (
              await req.payload.find({
                collection: 'users',
                depth: 0,
                pagination: false,
                select: {},
                req,
                overrideAccess: false,
                where: mergeListSearchAndWhere({
                  collectionConfig: req.payload.collections.users.config,
                  search: matchingSelection.search ?? '',
                  where: matchingSelection.where,
                }),
              })
            ).docs.map(({ id }) => id)
          : [...new Set(ids as number[])]

    const started = await initTransaction(req)
    const affected: number[] = []
    try {
      for (const id of accountIds.sort((first, second) => first - second)) {
        await lockPasswordAccount(req, id)
        const account = await findPasswordAccount(req, id)
        if (
          !account ||
          account.invitationPending ||
          (legacy === true && account.passwordPolicyVersion)
        )
          continue

        const currentDue = account.passwordChangeRequiredAt
        const timestamp =
          currentDue && Date.parse(currentDue) < due.getTime() ? currentDue : due.toISOString()
        if (timestamp === currentDue) continue
        await req.payload.db.updateOne({
          collection: 'users',
          id,
          req,
          data: { passwordChangeRequiredAt: timestamp },
        })
        if (due === now) {
          await req.payload.db.updateOne({
            collection: 'users',
            id,
            req,
            data: { sessions: [], updatedAt: null },
          })
        }
        affected.push(id)
      }
      if (affected.length) {
        await req.payload.create({
          collection: 'password-policy-audit',
          req,
          data: {
            actorId: String(req.user?.id),
            accountIds: affected,
            requiredAt: due.toISOString(),
            reason: legacy === true ? 'rollout' : 'administrator',
          },
        })
      }
      if (started) await commitTransaction(req)
    } catch (error) {
      if (started) await killTransaction(req)
      throw error
    }
    return json({ affected: affected.length, requiredAt: due.toISOString() })
  },
}

const passwordStatus: Endpoint = {
  path: '/password-status',
  method: 'get',
  async handler(req) {
    if (!req.user) return json({}, 401)
    const account = await findPasswordAccount(req, req.user.id)
    if (!account) return json({}, 401)
    return json({
      dueAt: getPasswordDeadline(account),
      unverified: Boolean(account.passwordBreachCheckDueAt),
    })
  },
}

export const passwordEndpoints = [invite, resendInvitation, requirePasswordChange, passwordStatus]
