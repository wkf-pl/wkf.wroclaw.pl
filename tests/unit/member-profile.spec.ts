import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { MemberProfiles } from '@/collections/MemberProfiles'
import {
  createBaseProfileSlug,
  normalizeContactAddress,
  validateContactAddress,
} from '@/modules/members/member-profile'
import { memberProfilePhotoMimeTypes } from '@/modules/members/member-profile-photo-options'
import { getMemberProfileImageURL } from '@/modules/members/member-profile-image'
import { createRichTextDocument, extractMemberProfileText } from '@/modules/members/rich-text'

function findNamedField(fields: typeof MemberProfiles.fields, name: string) {
  for (const field of fields) {
    if (field.type !== 'tabs') continue
    for (const tab of field.tabs) {
      const result = tab.fields.find((tabField) => 'name' in tabField && tabField.name === name)
      if (result) return result
    }
  }

  throw new Error(`Missing member profile field: ${name}`)
}

describe('member profile validation', () => {
  it('uses one required public name with the agreed length limit', () => {
    const field = findNamedField(MemberProfiles.fields, 'publicName')

    expect(field).toMatchObject({ maxLength: 120, required: true, type: 'text' })
  })

  it('creates a safe stable slug base, including a fallback', () => {
    expect(createBaseProfileSlug('Anna „Smoczyca” Kowalska')).toBe('anna-smoczyca-kowalska')
    expect(createBaseProfileSlug('---')).toBe('member')
  })

  it('offers two optional multiselects from the RPG system tag group', () => {
    for (const [name, label] of [
      ['playedSystems', 'Gram'],
      ['runSystems', 'Prowadzę'],
    ]) {
      const field = findNamedField(MemberProfiles.fields, name)
      expect(field).not.toHaveProperty('required', true)
      expect(field).toMatchObject({
        admin: { allowCreate: false },
        filterOptions: expect.any(Function),
        hasMany: true,
        label,
        relationTo: 'tags',
        type: 'relationship',
      })
    }
  })

  it('uses Rich Text for the bio and plain text for interests', () => {
    expect(findNamedField(MemberProfiles.fields, 'about')).toMatchObject({ type: 'richText' })
    expect(findNamedField(MemberProfiles.fields, 'interests')).toMatchObject({ type: 'text' })
  })

  it('converts plain text to Rich Text and extracts safe card copy', () => {
    const richText = createRichTextDocument(['Pierwszy akapit', 'Drugi akapit'])

    expect(extractMemberProfileText(richText)).toBe('Pierwszy akapit Drugi akapit')
    expect(extractMemberProfileText(richText, 18)).toBe('Pierwszy akapit…')
  })

  it('uses native drafts and retains at most 20 document versions', () => {
    expect(MemberProfiles.versions).toEqual({ drafts: true, maxPerDoc: 20 })
  })

  it('normalizes email and rejects non-HTTPS contact links', () => {
    expect(findNamedField(MemberProfiles.fields, 'contactChannels')).toMatchObject({
      admin: {
        components: {
          RowLabel: '/components/admin/DynamicRowLabel#ContactChannelRowLabel',
        },
      },
    })
    expect(normalizeContactAddress('email', 'Klubowicz@example.com')).toBe(
      'mailto:Klubowicz@example.com',
    )
    expect(validateContactAddress('javascript:alert(1)', { siblingData: { type: 'other' } })).toBe(
      'Link musi używać protokołu HTTPS.',
    )
    expect(
      validateContactAddress('https://example.com/profile', { siblingData: { type: 'other' } }),
    ).toBe(true)
  })

  it('accepts AVIF but excludes SVG and animated image formats', () => {
    expect(memberProfilePhotoMimeTypes).toContain('image/avif')
    expect(memberProfilePhotoMimeTypes).not.toContain('image/svg+xml')
    expect(memberProfilePhotoMimeTypes).not.toContain('image/gif')
  })

  it('uses the WebP placeholder when a profile has no photo', () => {
    expect(getMemberProfileImageURL({ id: 1, photo: null }, 'card')).toBe(
      '/assets/member-profile-placeholder.webp',
    )
    expect(
      existsSync(resolve(process.cwd(), 'public/assets/member-profile-placeholder.webp')),
    ).toBe(true)
  })
})
