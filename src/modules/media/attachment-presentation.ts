import type { ContentListingPresentation } from '@/modules/content/content-listing-presentation'
import { getListingComponents, type ListingView } from '@/modules/content/listing-view'
import type { RasterIconName } from '@/modules/icons/icon-registry'
import type { PublicMediaListItem } from './media-listing'

const fileTypes = {
  ZIP: 'file-zip',
  PDF: 'file-pdf',
  TXT: 'file-txt',
  MD: 'file-md',
  HTML: 'file-html',
} as const satisfies Record<string, RasterIconName>

type FileFormat = keyof typeof fileTypes

const extensionAliases = new Map<string, FileFormat>([
  ['HTM', 'HTML'],
  ['MARKDOWN', 'MD'],
])

const mimeTypes = new Map<string, FileFormat>([
  ['application/zip', 'ZIP'],
  ['application/x-zip-compressed', 'ZIP'],
  ['application/pdf', 'PDF'],
  ['text/plain', 'TXT'],
  ['text/markdown', 'MD'],
  ['text/x-markdown', 'MD'],
  ['text/html', 'HTML'],
  ['application/xhtml+xml', 'HTML'],
])

export function getAttachmentFileType({
  filename,
  mimeType,
}: Pick<PublicMediaListItem, 'filename' | 'mimeType'>) {
  const extensionStart = filename.lastIndexOf('.')
  const extension = extensionStart > 0 ? filename.slice(extensionStart + 1).toUpperCase() : ''
  const normalizedExtension = extensionAliases.get(extension) ?? extension
  const normalizedMimeType = mimeType?.split(';')[0].trim().toLowerCase()
  // A specific filename extension distinguishes formats stored with a generic MIME type.
  const format = isKnownFileType(normalizedExtension)
    ? normalizedExtension
    : mimeTypes.get(normalizedMimeType ?? '')

  return {
    icon: format ? fileTypes[format] : ('document' as const),
    label: format || extension || normalizedMimeType?.split('/').at(-1)?.toUpperCase() || 'Plik',
  }
}

function isKnownFileType(format: string): format is FileFormat {
  return Object.hasOwn(fileTypes, format)
}

const fileSizeFormatter = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 1 })
const attachmentDateFormatters = {
  full: new Intl.DateTimeFormat('pl-PL', { dateStyle: 'long', timeZone: 'Europe/Warsaw' }),
  short: new Intl.DateTimeFormat('pl-PL', { dateStyle: 'short', timeZone: 'Europe/Warsaw' }),
}

export function formatAttachmentFileSize(filesize: null | number): string {
  if (!filesize || filesize < 1) return ''
  const units = ['B', 'KiB', 'MiB', 'GiB']
  const unitIndex = Math.min(Math.floor(Math.log(filesize) / Math.log(1024)), units.length - 1)
  const value = filesize / 1024 ** unitIndex
  return `${fileSizeFormatter.format(value)} ${units[unitIndex]}`
}

export function presentAttachment(
  item: PublicMediaListItem,
  view: ListingView,
): ContentListingPresentation {
  const components = getListingComponents(view)
  const type = getAttachmentFileType(item)
  const date = new Date(item.createdAt)
  return {
    attachment: { icon: type.icon },
    excerpt:
      view.information.excerpt && item.description
        ? { kind: 'plain', value: item.description }
        : undefined,
    facts: [],
    image: item.isImage && item.url ? { kind: 'media', media: item } : undefined,
    kindLabel: components.kind === 'none' ? '' : type.label,
    highlightKindLabel: components.kind === 'highlighted',
    hideTitle: !components.title && Boolean(item.url),
    actionStyle: item.url ? components.actions : 'none',
    metadataDate:
      components.date !== 'none' && !Number.isNaN(date.valueOf())
        ? {
            dateTime: item.createdAt,
            label: attachmentDateFormatters[components.date].format(date),
          }
        : undefined,
    metadataText: components.other ? formatAttachmentFileSize(item.filesize) : undefined,
    title: item.filename,
    url: item.url ?? '',
  }
}
