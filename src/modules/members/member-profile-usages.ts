import type { Payload } from 'payload'
import { sql } from '@payloadcms/db-postgres'

type MemberProfileUsageArguments = {
  id: number | string
  isPublic: boolean
  payload: Payload
  slug?: null | string
}

export type MemberProfileUsage = {
  adminPath?: string
  label: string
  publicPath?: string
  status?: 'draft' | 'published'
  type: 'catalog' | 'page' | 'profile'
}

export type MemberProfileUsageResolver = (
  arguments_: MemberProfileUsageArguments,
) => MemberProfileUsage[] | Promise<MemberProfileUsage[]>

const resolveApplicationRoutes: MemberProfileUsageResolver = ({ isPublic, slug }) => [
  ...(slug
    ? [
        {
          label: 'Profil publiczny',
          publicPath: `/members/${slug}`,
          type: 'profile' as const,
        },
      ]
    : []),
  ...(isPublic
    ? [
        {
          label: 'Katalog klubowiczów',
          publicPath: '/members',
          type: 'catalog' as const,
        },
      ]
    : []),
]

const resolvePageBlocks: MemberProfileUsageResolver = async ({ id, payload }) => {
  const memberID = Number(id)
  const relationshipResult = await payload.db.drizzle.execute(
    payload.db.blocksAsJSON
      ? sql`
          SELECT page.id AS "pageId"
          FROM _block_layout_references reference
          JOIN pages page ON page.id = reference.owner_id
          WHERE reference.owner_table = 'pages' AND reference.layout_column = 'layout'
            AND reference.member_profiles_id = ${memberID}
            AND jsonb_path_exists(page.layout,
              'strict $.** ? (@.blockType == "listing").items[*].item ? (@.relationTo == "member-profiles" && @.value == $memberID)',
              jsonb_build_object('memberID', ${memberID}::integer), true)
        `
      : sql`
          SELECT DISTINCT "parent_id" AS "pageId"
          FROM "pages_rels"
          WHERE "member_profiles_id" = ${memberID}
            AND "path" LIKE '%.items.%.item'
        `,
  )
  const pageIDs = relationshipResult.rows.flatMap((row) => {
    const pageID = (row as { pageId?: unknown }).pageId
    return typeof pageID === 'number' ? [pageID] : []
  })
  if (pageIDs.length === 0) return []

  const pages = await payload.find({
    collection: 'pages',
    depth: 0,
    limit: 100,
    overrideAccess: true,
    pagination: false,
    select: {
      _status: true,
      slug: true,
      title: true,
    },
    sort: 'title',
    where: {
      id: {
        in: pageIDs,
      },
    },
  })

  return pages.docs.map((page) => ({
    adminPath: `/admin/collections/pages/${page.id}`,
    label: page.title || page.slug || String(page.id),
    publicPath: page._status === 'published' && page.slug ? `/${page.slug}` : undefined,
    status: page._status === 'published' ? 'published' : 'draft',
    type: 'page',
  }))
}

export const memberProfileUsageResolvers: readonly MemberProfileUsageResolver[] = [
  resolveApplicationRoutes,
  resolvePageBlocks,
]

export async function findMemberProfileUsages(
  arguments_: MemberProfileUsageArguments,
): Promise<MemberProfileUsage[]> {
  const usages = await Promise.all(
    memberProfileUsageResolvers.map((resolver) => resolver(arguments_)),
  )
  return usages.flat()
}
