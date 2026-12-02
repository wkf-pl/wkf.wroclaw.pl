import { afterEach, expect, it, vi } from 'vitest'

import {
  buildRequestURL,
  extractPublicValue,
  isPublicAddress,
} from '@/modules/live-data/connection'
import {
  resolveParameters,
  type Parameter,
  type RequestParameter,
} from '@/modules/live-data/parameters'
import { createBlockHandle, readBlockHandle } from '@/modules/live-data/public-block'
import { decryptToken, encryptToken } from '@/modules/live-data/secrets'

afterEach(() => vi.unstubAllEnvs())

const parameters: Parameter[] = [
  { key: 'eventId', label: 'ID', type: 'text', origin: 'override', collection: 'events' },
  { key: 'limit', label: 'Limit', type: 'integer', origin: 'block', defaultValue: 0 },
  { key: 'all', label: 'Wszystkie', type: 'boolean', origin: 'block', defaultValue: true },
]
const requestParameters: RequestParameter[] = [
  { key: 'eventId', name: 'id', placement: 'path', required: true },
  { key: 'limit', name: 'limit', placement: 'query' },
  { key: 'all', name: 'all', placement: 'query' },
]

it('resolves typed overrides, record data, and defaults without dropping false, zero or leading zeros', async () => {
  const readValue = vi.fn(async () => ({ eticket: { eventId: '000123' } }))
  const options = { integration: 'eticket', parameters, readValue, requestParameters }
  const actual = await resolveParameters({
    ...options,
    bindings: [
      { key: 'eventId', mode: 'current' },
      { key: 'all', mode: 'literal', value: false },
    ],
  })
  expect([...actual!]).toEqual([
    ['eventId', '000123'],
    ['limit', 0],
    ['all', false],
  ])
  expect(
    await resolveParameters({
      ...options,
      bindings: [{ key: 'eventId', mode: 'current', value: '01' }],
    }),
  ).toEqual(
    new Map<string, string | boolean | number>([
      ['eventId', '01'],
      ['limit', 0],
      ['all', true],
    ]),
  )
  expect(await resolveParameters({ ...options, bindings: [] })).toBeUndefined()
})

it('limits the destination, binds path segments, and extracts only the configured scalar', () => {
  const origin = 'https://tickets.example.com'
  vi.stubEnv('WKF_LIVE_DATA_ORIGINS', origin)
  expect(
    buildRequestURL(origin, '/events/{id}', requestParameters, new Map([['eventId', '000123']]))
      ?.href,
  ).toBe(origin + '/events/000123')
  expect(
    buildRequestURL(
      origin,
      '/events/{id}',
      requestParameters,
      new Map([['eventId', '../unexpected']]),
    ),
  ).toBeUndefined()
  expect(
    buildRequestURL('https://unapproved.example.com', '/events/{id}', requestParameters, new Map()),
  ).toBeUndefined()
  expect(isPublicAddress('10.0.0.1', 4)).toBe(false)
  expect(isPublicAddress('169.254.169.254', 4)).toBe(false)
  expect(isPublicAddress('::ffff:127.0.0.1', 6)).toBe(false)
  expect(isPublicAddress('1.1.1.1', 4)).toBe(true)
  expect(extractPublicValue('{"data":{"remaining":0},"private":"unused"}', 'data.remaining')).toBe(
    0,
  )
  expect(extractPublicValue('{"data":{"remaining":0}}', 'data')).toBeUndefined()
})

it('binds ciphertext to a connection and rejects changed placement handles', () => {
  vi.stubEnv('WKF_LIVE_DATA_ENCRYPTION_KEY', Buffer.alloc(32, 87).toString('base64'))
  const context = Buffer.from('connection')
  const ciphertext = encryptToken('example-token', context)
  expect(ciphertext).not.toContain('example-token')
  expect(encryptToken('example-token', context)).not.toBe(ciphertext)
  expect(decryptToken(ciphertext, context)).toBe('example-token')
  expect(() => decryptToken(ciphertext, Buffer.from('other connection'))).toThrow()
  const placement = { block: 'sample', target: { collection: 'events' as const, id: 8 } }
  const handle = createBlockHandle(placement)
  expect(readBlockHandle(handle)).toEqual(placement)
  expect(readBlockHandle('x' + handle)).toBeUndefined()
})
