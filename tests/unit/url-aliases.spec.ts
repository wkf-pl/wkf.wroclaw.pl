import { describe, expect, it } from 'vitest'

import { UrlAliases } from '@/collections/UrlAliases'
import {
  appendSearchParameters,
  normalizeUrlAliasSlug,
  resolveUrlAliasTarget,
  validateUrlAliasSlugFormat,
} from '@/modules/url-aliases/url-aliases'

const publishedDocument = (slug: string, extra: Record<string, unknown> = {}) => ({
  _status: 'published',
  id: 1,
  slug,
  ...extra,
})

describe('URL aliases', () => {
  it('uses separate type and target controls in one admin field', () => {
    const targetField = UrlAliases.fields.find(
      (field) => 'name' in field && field.name === 'target',
    )

    expect(targetField).toMatchObject({
      admin: {
        components: {
          Field: '/components/admin/UrlAliasTargetField#UrlAliasTargetField',
        },
      },
      label: 'Cel',
      relationTo: [
        'pages',
        'posts',
        'events',
        'event-cycles',
        'partners',
        'topics',
        'tags',
        'media',
      ],
      required: true,
      type: 'relationship',
    })
    expect(UrlAliases.fields).toHaveLength(2)
  })

  it.each([
    ['pages', publishedDocument('o-klubie'), '/o-klubie'],
    ['posts', publishedDocument('aktualnosc'), '/blog/aktualnosc'],
    ['events', publishedDocument('spotkanie'), '/events/spotkanie'],
    ['event-cycles', publishedDocument('czwartki'), '/events/series/czwartki'],
    ['partners', publishedDocument('partner'), '/partners/partner'],
    ['topics', { id: 1, slug: 'gry' }, '/topic/gry'],
    ['tags', { id: 1, slug: 'rpg' }, '/tag/rpg'],
  ] as const)('resolves %s to its canonical path', (relationTo, value, expected) => {
    expect(resolveUrlAliasTarget({ target: { relationTo, value } })).toBe(expected)
  })

  it('uses the same-origin Media endpoint and encodes the filename', () => {
    expect(
      resolveUrlAliasTarget({
        target: {
          relationTo: 'media',
          value: { id: 17, filename: 'Statut WKF #1.pdf', url: 'https://example.com/wrong' },
        },
      }),
    ).toBe('/api/media/file/Statut%20WKF%20%231.pdf')
  })

  it('does not resolve unpublished, unpopulated, or incomplete targets', () => {
    expect(
      resolveUrlAliasTarget({
        target: { relationTo: 'posts', value: { _status: 'draft', id: 1, slug: 'draft' } },
      }),
    ).toBeNull()
    expect(resolveUrlAliasTarget({ target: { relationTo: 'posts', value: 1 } })).toBeNull()
    expect(
      resolveUrlAliasTarget({
        target: { relationTo: 'media', value: { id: 17 } },
      }),
    ).toBeNull()
  })

  it('normalizes a source address and rejects reserved roots', () => {
    expect(normalizeUrlAliasSlug({ value: '/Statut/' } as never)).toBe('statut')
    expect(validateUrlAliasSlugFormat('statut')).toBe(true)
    for (const reservedSlug of [
      'admin',
      'api',
      'assets',
      'blog',
      'topic',
      'content',
      'dokumenty',
      'events',
      'health',
      'members',
      'partners',
      'preview',
      'tag',
    ]) {
      expect(validateUrlAliasSlugFormat(reservedSlug)).toBeTypeOf('string')
    }
  })

  it('preserves single and repeated search parameters in the destination', () => {
    expect(
      appendSearchParameters('/api/media/file/statut.pdf', {
        download: '1',
        source: ['menu', 'footer'],
      }),
    ).toBe('/api/media/file/statut.pdf?download=1&source=menu&source=footer')
  })
})
