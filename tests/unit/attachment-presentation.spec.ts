import { describe, expect, it } from 'vitest'

import { resolveListingView } from '@/modules/content/listing-view'
import { getAttachmentFileType, presentAttachment } from '@/modules/media/attachment-presentation'
import type { PublicMediaListItem } from '@/modules/media/media-listing'

const attachment: PublicMediaListItem = {
  id: 1,
  alt: 'Scenariusz',
  createdAt: '2026-11-29T12:00:00Z',
  description: 'Materiały sesji',
  filename: 'jaskinie-orkow.zip',
  filesize: 2048,
  height: null,
  isImage: false,
  mimeType: 'application/octet-stream',
  url: '/api/media/file/jaskinie-orkow.zip',
  width: null,
}

describe('attachment presentation', () => {
  it.each([
    ['jaskinie-orkow.ZIP', 'application/octet-stream', 'file-zip', 'ZIP'],
    ['scenariusz.pdf', null, 'file-pdf', 'PDF'],
    ['spis.txt', 'text/plain', 'file-txt', 'TXT'],
    ['instrukcja.markdown', 'text/plain', 'file-md', 'MD'],
    ['przygoda.htm', 'application/octet-stream', 'file-html', 'HTML'],
    ['bez-rozszerzenia', 'TEXT/HTML; charset=utf-8', 'file-html', 'HTML'],
    ['dane.csv', 'text/csv', 'document', 'CSV'],
  ])('selects an icon for %s', (filename, mimeType, icon, label) => {
    expect(getAttachmentFileType({ filename, mimeType })).toEqual({ icon, label })
  })

  it('uses the listing options for file metadata without dropping its icon or URL', () => {
    const { view } = resolveListingView({
      preset: 'compact',
      overrides: { components: { kind: 'none', date: 'none', other: true } },
    })
    expect(presentAttachment(attachment, view)).toMatchObject({
      attachment: { icon: 'file-zip' },
      excerpt: undefined,
      kindLabel: '',
      metadataDate: undefined,
      metadataText: '2 KiB',
      title: attachment.filename,
      url: attachment.url,
    })
  })
})
