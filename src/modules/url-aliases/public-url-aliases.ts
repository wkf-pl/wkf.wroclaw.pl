import { cache } from 'react'
import { getPayload } from 'payload'

import config from '@payload-config'

import { cachePublicData, publicCacheTags } from '@/modules/cache/public-data-cache'
import { publicRequestContext } from '@/modules/content/public-access'
import { publicLinkTargetPopulate } from '@/modules/content/public-content'

import { resolveUrlAliasTarget } from './url-aliases'

const findPublicUrlAliasDestinationCached = cachePublicData(
  'public-url-alias-target',
  async (slug: string): Promise<{ href: string; permanent: boolean } | null> => {
    const payload = await getPayload({ config })
    const result = await payload.find({
      collection: 'url-aliases',
      context: publicRequestContext,
      depth: 1,
      limit: 1,
      overrideAccess: false,
      pagination: false,
      populate: {
        ...publicLinkTargetPopulate,
        media: { filename: true },
      },
      user: null,
      where: { slug: { equals: slug } },
    })

    const alias = result.docs[0]
    if (!alias) return null

    const href = resolveUrlAliasTarget(alias)
    return href ? { href, permanent: alias.target?.relationTo !== 'media' } : null
  },
  {
    revalidate: 300,
    tags: [
      publicCacheTags.urlAliases,
      publicCacheTags.media,
      publicCacheTags.pages,
      publicCacheTags.posts,
      publicCacheTags.events,
      publicCacheTags.eventCycles,
      publicCacheTags.partners,
      publicCacheTags.contentListings,
    ],
  },
)

export const findPublicUrlAliasDestination = cache(findPublicUrlAliasDestinationCached)
