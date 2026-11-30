// Exercise the backfill on a restored database copy. DDL and data writes are rolled back together.
import 'dotenv/config'

import type { MigrateUpArgs } from '@payloadcms/db-postgres'
import { createLocalReq, getPayload, initTransaction, killTransaction } from 'payload'
import { installBlockJSONForeignKeys } from '../migrations/lib/block-json-foreign-keys'
import { convertBlockLayoutStorage } from '../migrations/lib/block-layout-json'

const databaseURL = process.env.WKF_BLOCK_REHEARSAL_DATABASE_URL
if (!databaseURL)
  throw new Error('Set WKF_BLOCK_REHEARSAL_DATABASE_URL to a restored database copy.')
process.env.DATABASE_URL = databaseURL
process.env.PAYLOAD_DROP_DATABASE = 'false'
process.env.PAYLOAD_RUN_MIGRATIONS_ON_START = 'false'
const { default: config } = await import('../src/payload.config')
const payload = await getPayload({ config, disableOnInit: true })
try {
  const req = await createLocalReq({}, payload)
  await initTransaction(req)
  const transactionID = await req.transactionID
  try {
    const db = (transactionID == null ? undefined : payload.db.sessions?.[transactionID]?.db) as
      MigrateUpArgs['db'] | undefined
    if (!db) throw new Error('Missing PostgreSQL transaction.')
    const result = await convertBlockLayoutStorage({ db, req, payload })
    await installBlockJSONForeignKeys(db)
    payload.logger.info(
      `Verified ${result.documents} current records and ${result.versions} historical versions; removed ${result.removedTables} tables in the rehearsal transaction.`,
    )
    payload.logger.info(
      { orphanedRelationships: result.orphanedRelationships },
      'Orphaned block relationships',
    )
  } finally {
    await killTransaction(req)
  }
} finally {
  await payload.destroy()
}

// The Payload PostgreSQL adapter retains its startup connection after destroy().
process.exit(0)
