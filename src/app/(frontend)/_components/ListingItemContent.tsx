import Link from 'next/link'
import type { AnchorHTMLAttributes } from 'react'

import { RasterIcon } from '@/components/RasterIcon'
import type {
  ContentListingFact,
  ContentListingPresentation,
} from '@/modules/content/content-listing-presentation'

export function ListingFactValue({ fact }: { fact: ContentListingFact }) {
  return (
    <span>
      {fact.dateTime ? (
        <time dateTime={fact.dateTime}>{fact.value}</time>
      ) : fact.href ? (
        <a href={fact.href}>{fact.value}</a>
      ) : (
        fact.value
      )}
      {fact.address ? <span className="listingVenueAddress">{fact.address}</span> : null}
    </span>
  )
}

export function ListingActionContent({
  style,
  icon,
  label,
  iconLast = false,
}: {
  style?: ContentListingPresentation['actionStyle']
  icon: 'calendar' | 'arrow-right' | 'download'
  label: string
  iconLast?: boolean
}) {
  const graphic = style !== 'text' ? <RasterIcon name={icon} size="small" /> : null
  return (
    <>
      {!iconLast ? graphic : null}
      <span className={style === 'icon' ? 'srOnly' : undefined}>{label}</span>
      {iconLast ? graphic : null}
    </>
  )
}

export function ListingPrimaryLink({
  presentation,
  children,
  className,
  ...attributes
}: Pick<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  'aria-label' | 'children' | 'className' | 'tabIndex'
> & {
  presentation: ContentListingPresentation
}) {
  if (presentation.attachment) {
    return presentation.url ? (
      <a
        className={className}
        href={presentation.url}
        rel="noopener noreferrer"
        target="_blank"
        {...attributes}
      >
        {children}
      </a>
    ) : (
      <span className={className}>{children}</span>
    )
  }

  return (
    <Link className={className} href={presentation.url} prefetch={false} {...attributes}>
      {children}
    </Link>
  )
}

export function ListingAttachmentPreview({
  attachment,
}: {
  attachment: NonNullable<ContentListingPresentation['attachment']>
}) {
  return (
    <span className="listingAttachmentPreview">
      <RasterIcon className="attachmentFileIcon" name={attachment.icon} size="medium" />
    </span>
  )
}

export function ListingItemTitle({
  presentation,
  showAttachmentIcon,
}: {
  presentation: ContentListingPresentation
  showAttachmentIcon?: boolean
}) {
  const title = presentation.hideTitle ? (
    <span className="srOnly">{presentation.title}</span>
  ) : (
    presentation.title
  )
  return showAttachmentIcon && presentation.attachment ? (
    <span className="listingAttachmentTitle">
      <RasterIcon name={presentation.attachment.icon} size="small" />
      {title}
    </span>
  ) : (
    title
  )
}
