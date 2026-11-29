import { redirect } from 'next/navigation'

import type { AttachmentsBlock, Media, MediaGalleryBlock } from '@/payload-types'
import { getRelationshipId } from '@/lib/relationships'
import { createPaginatedURL, resolveBlockPagination } from '@/modules/content/pagination'
import { normalizeContentPresentation } from '@/modules/content/content-presentation'
import { getAttachmentListingFallback } from '@/modules/content/listing-view'
import {
  resolvePublicListingDecorationMedia,
  resolvePublicListingView,
} from '@/modules/content/public-listing-view'
import { presentAttachment } from '@/modules/media/attachment-presentation'
import { findPublicMedia, type MediaListingKind } from '@/modules/media/media-listing'

import { AttachmentList } from './AttachmentList'
import { ConfiguredContentList } from './ConfiguredContentList'
import { ContentPresentation } from './ContentPresentation'
import { ContentPagination } from './ContentPagination'
import { MediaGallery } from './MediaGallery'

type MediaBlockSectionProperties = {
  block: AttachmentsBlock | MediaGalleryBlock
  blockPath: string
  presentationPlacement?: 'block' | 'tab'
  pathname: string
  searchParams: Record<string, string | string[] | undefined>
}

export async function MediaBlockSection(properties: MediaBlockSectionProperties) {
  return (await resolveMediaBlockSection(properties)).content
}

export async function resolveMediaBlockSection({
  block,
  blockPath,
  pathname,
  presentationPlacement = 'block',
  searchParams,
}: MediaBlockSectionProperties) {
  const kind = block.blockType
  const { view } =
    block.blockType === 'attachments' && block.appearance != null
      ? await resolvePublicListingView({ ...block, view: getAttachmentListingFallback(block.view) })
      : { view: undefined }
  const isCarousel = view?.layout === 'carousel'
  const paginationEnabled = !isCarousel && Boolean(block.pagination)
  const { parameterName, requestedPage } = resolveBlockPagination({
    blockId: block.id,
    blockPath,
    enabled: paginationEnabled,
    parameterPrefix: kind,
    searchParams,
  })
  const result = await findPublicMedia({
    topicId: getRelationshipId(block.topic),
    kind,
    manualMedia: getManualMedia(block),
    page: requestedPage,
    pageSize: isCarousel ? Math.min(block.pageSize, 20) : block.pageSize,
    pagination: paginationEnabled,
    selectionMode: block.selectionMode,
    sort: block.sort ?? 'newest',
    tagId: getRelationshipId(block.tag),
  })

  if (paginationEnabled && requestedPage > result.totalPages) {
    redirect(createPaginatedURL(pathname, searchParams, parameterName, result.totalPages))
  }

  const media =
    view?.decoration && result.items.length
      ? await resolvePublicListingDecorationMedia(view)
      : undefined
  const content = (
    <div className={`mediaBlock mediaBlock-${kind}${view ? ' listingBlock' : ''}`}>
      {result.items.length ? (
        kind === 'mediaGallery' ? (
          <MediaGallery items={result.items} view={block.view} />
        ) : view ? (
          <ConfiguredContentList
            items={result.items.map((item) => presentAttachment(item, view))}
            view={view}
            media={media}
          />
        ) : (
          <AttachmentList items={result.items} view={block.view ?? 'list'} />
        )
      ) : (
        <p className="emptyState">{block.emptyMessage || getDefaultEmptyMessage(kind)}</p>
      )}
      {paginationEnabled ? (
        <ContentPagination
          currentPage={result.page}
          parameterName={parameterName}
          pathname={pathname}
          searchParams={searchParams}
          totalPages={result.totalPages}
        />
      ) : null}
    </div>
  )
  return {
    content: view?.decoration ? (
      content
    ) : (
      <ContentPresentation
        placement={presentationPlacement}
        presentation={normalizeContentPresentation(block)}
      >
        {content}
      </ContentPresentation>
    ),
    isEmpty: result.items.length === 0,
  }
}

function getManualMedia(block: AttachmentsBlock | MediaGalleryBlock): (Media | number)[] {
  return block.items?.map((item) => item.media) ?? []
}

function getDefaultEmptyMessage(kind: MediaListingKind): string {
  return kind === 'mediaGallery' ? 'Galeria nie zawiera jeszcze obrazów.' : 'Nie ma załączników.'
}
