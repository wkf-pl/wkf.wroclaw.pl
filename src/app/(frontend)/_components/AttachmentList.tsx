import { RasterIcon } from '@/components/RasterIcon'
import {
  formatAttachmentFileSize,
  getAttachmentFileType,
} from '@/modules/media/attachment-presentation'
import type { MediaListingView, PublicMediaListItem } from '@/modules/media/media-listing'
import { getResponsiveMedia } from '@/modules/media/media-url'

type AttachmentListProperties = {
  items: PublicMediaListItem[]
  view: MediaListingView
}

export function AttachmentList({ items, view }: AttachmentListProperties) {
  return (
    <div className={`mediaList mediaList-${view} attachmentList`}>
      {items.map((item) => {
        const { src, srcSet } = getResponsiveMedia(item)
        const fileType = getAttachmentFileType(item)
        const content = (
          <>
            <span className="attachmentPreview">
              {item.isImage && item.url ? (
                // eslint-disable-next-line @next/next/no-img-element -- Media URLs can use a runtime-configured Azure host.
                <img
                  alt=""
                  height={item.height ?? undefined}
                  loading="lazy"
                  sizes={srcSet ? '96px' : undefined}
                  src={src}
                  srcSet={srcSet}
                  width={item.width ?? undefined}
                />
              ) : (
                <RasterIcon className="attachmentFileIcon" name={fileType.icon} size="medium" />
              )}
            </span>
            <span className="attachmentContent">
              <strong>{item.filename}</strong>
              <span className="attachmentMetadata">
                {[fileType.label, formatAttachmentFileSize(item.filesize)]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {item.description ? (
                <span className="attachmentDescription">{item.description}</span>
              ) : null}
            </span>
          </>
        )

        return item.url ? (
          <a
            className="attachmentItem"
            href={item.url}
            key={item.id}
            rel="noopener noreferrer"
            target="_blank"
          >
            {content}
          </a>
        ) : (
          <div className="attachmentItem" key={item.id}>
            {content}
          </div>
        )
      })}
    </div>
  )
}
