import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { BlockList, isIP } from 'node:net'

import {
  asRecord,
  isParameterKey,
  isScalar,
  type RequestParameter,
  type Scalar,
} from './parameters'

export function approvedOrigins(): string[] {
  return (process.env.WKF_LIVE_DATA_ORIGINS ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => {
      try {
        const url = new URL(entry)
        return (
          url.origin === entry &&
          url.protocol === 'https:' &&
          !isIP(url.hostname.replace(/[\[\]]/g, '')) &&
          url.hostname.includes('.')
        )
      } catch {
        return false
      }
    })
}

export function approvedHeaders(): string[] {
  return (process.env.WKF_LIVE_DATA_KEY_HEADERS ?? 'x-api-key')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(
      (entry) => /^(?:x-[a-z0-9-]+|api-key)$/.test(entry) && !entry.startsWith('x-forwarded-'),
    )
}

export function buildRequestURL(
  origin: string,
  path: string,
  parameters: RequestParameter[],
  values: Map<string, Scalar>,
) {
  if (
    !approvedOrigins().includes(origin) ||
    !/^\/(?:[a-zA-Z0-9_~-]+|\{[a-zA-Z][a-zA-Z0-9_-]*\})(?:\/(?:[a-zA-Z0-9_~-]+|\{[a-zA-Z][a-zA-Z0-9_-]*\}))*\/?$/.test(
      path,
    )
  )
    return
  const pathParameters = parameters.filter(({ placement }) => placement === 'path')
  const placeholders = Array.from(path.matchAll(/\{([^}]+)\}/g), (match) => match[1])
  if (
    placeholders.some((name) => !pathParameters.some((parameter) => parameter.name === name)) ||
    pathParameters.some(({ name }) => !placeholders.includes(name))
  )
    return
  const segmentValues = new Map<string, string>()
  for (const parameter of pathParameters) {
    const value = values.get(parameter.key)
    if (value === undefined || !/^[a-zA-Z0-9_~-]+(?:\.[a-zA-Z0-9_~-]+)*$/.test(String(value)))
      return
    segmentValues.set(parameter.name, String(value))
  }
  const url = new URL(
    path.replace(/\{([^}]+)\}/g, (_match, name: string) => segmentValues.get(name) ?? ''),
    origin,
  )
  for (const parameter of parameters) {
    const value = values.get(parameter.key)
    if (parameter.placement === 'query' && value !== undefined)
      url.searchParams.set(parameter.name, String(value))
  }
  return url
}

const blockedIPv4 = new BlockList()
for (const [address, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
] as const)
  blockedIPv4.addSubnet(address, bits, 'ipv4')

const publicIPv6 = new BlockList()
publicIPv6.addSubnet('2000::', 3, 'ipv6')
const blockedIPv6 = new BlockList()
for (const [address, bits] of [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20],
] as const) {
  blockedIPv6.addSubnet(address, bits, 'ipv6')
}

export function isPublicAddress(address: string, family: number) {
  if (family === 4) return !blockedIPv4.check(address, 'ipv4')
  return family === 6 && publicIPv6.check(address, 'ipv6') && !blockedIPv6.check(address, 'ipv6')
}

export async function readUpstream(url: URL, headers: Record<string, string>): Promise<string> {
  const signal = AbortSignal.timeout(5000)
  return new Promise((resolve, reject) => {
    const options = {
      method: 'GET',
      agent: false,
      autoSelectFamily: false,
      headers,
      signal,
      lookup(
        hostname: string,
        _options: unknown,
        callback: (error: NodeJS.ErrnoException | null, address: string, family: number) => void,
      ) {
        void lookup(hostname, { all: true }).then(
          (addresses) => {
            const address = addresses[0]
            if (
              !address ||
              addresses.some((entry) => !isPublicAddress(entry.address, entry.family))
            ) {
              callback(new Error('Invalid live-data destination'), '', 0)
              return
            }
            callback(null, address.address, address.family)
          },
          (error: NodeJS.ErrnoException) => callback(error, '', 0),
        )
      },
    }
    const outgoing = request(url, options, (response) => {
      if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
        response.destroy()
        reject(new Error('Live-data request failed'))
        return
      }
      const chunks: Buffer[] = []
      let size = 0
      response.on('data', (chunk: Buffer) => {
        size += chunk.length
        if (size > 128 * 1024) response.destroy(new Error('Live-data response exceeds limit'))
        else chunks.push(chunk)
      })
      response.on('error', reject)
      response.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    })
    outgoing.on('error', reject)
    outgoing.end()
  })
}

export function extractPublicValue(
  body: string,
  responseField?: string | null,
): Scalar | undefined {
  if (!responseField) return body.length <= 4096 ? body : undefined
  let value: unknown = JSON.parse(body)
  for (const field of responseField.split('.')) {
    if (!isParameterKey(field)) return
    const record = asRecord(value)
    if (!record || !Object.hasOwn(record, field)) return
    value = record[field]
  }
  if (isScalar(value) && (typeof value !== 'string' || value.length <= 4096)) return value
}
