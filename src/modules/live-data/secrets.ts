import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import type { Endpoint } from 'payload'

import { isAdministrator } from '@/modules/membership/role-access'

function encryptionKey() {
  const key = Buffer.from(process.env.WKF_LIVE_DATA_ENCRYPTION_KEY ?? '', 'base64')
  if (key.length !== 32) throw new Error('Live-data encryption key is unavailable')
  return key
}

function connectionContext(integration: {
  id: number
  origin: string
  authentication: string
  keyHeader?: string | null
}) {
  return Buffer.from(
    JSON.stringify([
      integration.id,
      integration.origin,
      integration.authentication,
      integration.keyHeader ?? '',
    ]),
  )
}

export function encryptToken(value: string, context: Buffer) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), nonce)
  cipher.setAAD(context)
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString('base64')
}

export function decryptToken(value: string, context: Buffer) {
  const data = Buffer.from(value, 'base64')
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), data.subarray(0, 12))
  decipher.setAAD(context)
  decipher.setAuthTag(data.subarray(12, 28))
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8')
}

export async function readIntegrationToken(
  payload: Parameters<Endpoint['handler']>[0]['payload'],
  integration: Parameters<typeof connectionContext>[0],
) {
  const secret = await findSecret(payload, integration.id)
  return secret ? decryptToken(secret.ciphertext, connectionContext(integration)) : undefined
}

async function findSecret(
  payload: Parameters<Endpoint['handler']>[0]['payload'],
  integrationID: number,
) {
  const result = await payload.find({
    collection: 'integration-secrets',
    where: { integration: { equals: integrationID } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return result.docs[0]
}

export const tokenEndpoints: Endpoint[] = [
  {
    path: '/:id/token',
    method: 'get',
    async handler(req) {
      if (!(await isAdministrator(req))) return new Response(null, { status: 403 })
      const id = Number(req.routeParams?.id)
      if (!Number.isSafeInteger(id) || id < 1) return new Response(null, { status: 404 })
      const secret = await findSecret(req.payload, id)
      return Response.json(
        { configured: Boolean(secret) },
        { headers: { 'Cache-Control': 'no-store' } },
      )
    },
  },
  {
    path: '/:id/token',
    method: 'post',
    async handler(req) {
      if (!(await isAdministrator(req))) return new Response(null, { status: 403 })
      const origin = req.headers.get('origin')
      const trustedOrigin = req.payload.config.serverURL || (req.url ? new URL(req.url).origin : '')
      if (!origin || origin !== trustedOrigin) return new Response(null, { status: 403 })
      if (!req.headers.get('content-type')?.startsWith('application/json'))
        return new Response(null, { status: 415 })
      const id = Number(req.routeParams?.id)
      if (!Number.isSafeInteger(id) || id < 1) return new Response(null, { status: 404 })
      try {
        const integration = await req.payload.findByID({
          collection: 'live-data-integrations',
          id,
          depth: 0,
          req,
          overrideAccess: false,
        })
        const body: unknown = await req.json?.()
        if (!body || typeof body !== 'object' || !('token' in body))
          return new Response(null, { status: 400 })
        const { token } = body
        const current = await findSecret(req.payload, id)
        if (token === null) {
          if (current)
            await req.payload.delete({
              collection: 'integration-secrets',
              id: current.id,
              overrideAccess: true,
            })
          return Response.json({ configured: false })
        }
        if (
          integration.authentication === 'none' ||
          typeof token !== 'string' ||
          !/^[!-~]{1,4096}$/.test(token)
        ) {
          return new Response(null, { status: 400 })
        }
        const data = {
          integration: id,
          ciphertext: encryptToken(token, connectionContext(integration)),
        }
        if (current)
          await req.payload.update({
            collection: 'integration-secrets',
            id: current.id,
            data,
            overrideAccess: true,
          })
        else
          await req.payload.create({
            collection: 'integration-secrets',
            data,
            overrideAccess: true,
          })
        return Response.json({ configured: true }, { headers: { 'Cache-Control': 'no-store' } })
      } catch {
        return new Response(null, { status: 409 })
      }
    },
  },
]
