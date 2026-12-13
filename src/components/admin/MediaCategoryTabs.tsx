'use client'

import { useListDrawerContext, useListQuery } from '@payloadcms/ui'

import { getMediaCategoryWhere, type MediaCategory } from '@/modules/media/media-categories'

const mediaCategoryLabels: Record<MediaCategory, string> = {
  documents: 'Dokumenty',
  images: 'Obrazy',
  other: 'Inne',
}

function categoryIsSelected(category: MediaCategory, where: unknown): boolean {
  return JSON.stringify(where) === JSON.stringify(getMediaCategoryWhere(category))
}

export function MediaCategoryTabs() {
  const { handleWhereChange, query, refineListData } = useListQuery()
  const { isInDrawer } = useListDrawerContext()

  if (!handleWhereChange || !query) {
    return null
  }

  // The drawer combines its tab, advanced filters and field restrictions when it fetches rows.
  const drawerCategory = 'drawerCategoryWhere' in query ? query.drawerCategoryWhere : undefined
  const where = isInDrawer ? drawerCategory : query.where

  function selectCategory(category: MediaCategory) {
    const categoryWhere = getMediaCategoryWhere(category)
    if (isInDrawer) {
      const update = { drawerCategoryWhere: categoryWhere, page: 1 }
      void refineListData(update)
    } else {
      void handleWhereChange?.(categoryWhere)
    }
  }

  return (
    <div className="wkf-media-category-tabs">
      <div className="tabs-field__tabs-wrap">
        <div aria-label="Typ pliku" className="tabs-field__tabs">
          {(['images', 'documents', 'other'] as const).map((category) => {
            const selected =
              category === 'images' && !where ? true : categoryIsSelected(category, where)

            return (
              <button
                aria-pressed={selected}
                className={['tabs-field__tab-button', selected && 'tabs-field__tab-button--active']
                  .filter(Boolean)
                  .join(' ')}
                key={category}
                onClick={() => {
                  if (!selected) selectCategory(category)
                }}
                type="button"
              >
                {mediaCategoryLabels[category]}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
