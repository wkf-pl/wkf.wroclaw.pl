import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

import { installBlockJSONForeignKeys } from './lib/block-json-foreign-keys'
import { convertBlockLayoutStorage } from './lib/block-layout-json'

export async function up(args: MigrateUpArgs): Promise<void> {
  const result = await convertBlockLayoutStorage(args)
  await installBlockJSONForeignKeys(args.db)
  args.payload.logger.info(result, 'Converted block layouts to JSONB')
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  throw new Error(
    'Restore the pre-migration PostgreSQL recovery point to return to relational block storage.',
  )
}
