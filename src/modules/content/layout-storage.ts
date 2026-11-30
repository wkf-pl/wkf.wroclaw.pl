import { sql } from '@payloadcms/db-postgres'

export const layoutFieldsByOwner = {
  pages: ['layout'],
  posts: ['layout'],
  events: ['layout'],
  'event-cycles': ['layout', 'eventDefaults.layout'],
  partners: ['layout'],
  'page-templates': ['hero', 'informationPanel', 'content'],
  'homepage-sections': ['layout'],
} as const

export type LayoutOwner = keyof typeof layoutFieldsByOwner

export function layoutColumns(owner: LayoutOwner, version: boolean) {
  return layoutFieldsByOwner[owner].map((path) => ({
    path,
    column:
      (version ? 'version_' : '') +
      path.replaceAll('.', '_').replace(/[A-Z]/g, (letter) => '_' + letter.toLowerCase()),
  }))
}

// Deletion guards check current document rows and their latest versions, including trash.
export function currentJSONListingReferenceQueries(match: ReturnType<typeof sql>) {
  return (Object.keys(layoutFieldsByOwner) as LayoutOwner[]).flatMap((owner) =>
    [false, true].flatMap((version) => {
      const tableName = owner.replaceAll('-', '_')
      const table = sql.identifier(version ? `_${tableName}_v` : tableName)
      return layoutColumns(owner, version).map(
        ({ column }) => sql`
        SELECT 1 FROM ${table} owner
        CROSS JOIN LATERAL jsonb_path_query(
          owner.${sql.identifier(column)}, 'strict $.** ? (@.blockType == "listing")', '{}', true
        ) AS block(value)
        WHERE (${match}) ${version ? sql`AND owner.latest` : sql.empty()}
      `,
      )
    }),
  )
}
