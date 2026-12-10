// Recreates the isolated test database from committed migrations and verifies the migration set.

import { spawn } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { MigrateDownArgs, MigrateUpArgs, PostgresAdapter } from '@payloadcms/db-postgres'

import {
  legacyBlockTestDatabaseName,
  legacyBlockTestDatabaseURL,
  loadIntegrationTestEnvironment,
} from '../tests/helpers/test-environment'

const jsonMigrationName = '20261130_120000_blocks_as_json'
// These later migrations are independent of block storage and required by the current Payload config.
const legacyCompatibleMigrationsAfterCutover = new Set([
  '20261130_145203_member_profile_rpg_systems',
  '20261201_001525_password_policy',
])

type SchemaPreparationOptions = {
  expectedMigrationNames: readonly string[]
  getAppliedMigrationNames: () => Promise<string[]>
  migrateFresh: () => Promise<void>
}

export function getLegacyBlockMigrationNames(migrationNames: readonly string[]): string[] {
  const cutover = migrationNames.indexOf(jsonMigrationName)
  if (cutover === -1) throw new Error('Missing JSON blocks migration.')
  return migrationNames.filter(
    (name, index) => index < cutover || legacyCompatibleMigrationsAfterCutover.has(name),
  )
}

export async function prepareFreshTestSchema({
  expectedMigrationNames,
  getAppliedMigrationNames,
  migrateFresh,
}: SchemaPreparationOptions): Promise<void> {
  await migrateFresh()
  const appliedMigrationNames = await getAppliedMigrationNames()
  const missingMigrationNames = expectedMigrationNames.filter(
    (migrationName) => !appliedMigrationNames.includes(migrationName),
  )
  const unexpectedMigrationNames = appliedMigrationNames.filter(
    (migrationName) => !expectedMigrationNames.includes(migrationName),
  )

  if (missingMigrationNames.length > 0 || unexpectedMigrationNames.length > 0) {
    throw new Error(
      [
        'Payload migrations did not create the expected schema.',
        `Missing migrations: ${missingMigrationNames.join(', ') || '<none>'}.`,
        `Unexpected migrations: ${unexpectedMigrationNames.join(', ') || '<none>'}.`,
      ].join(' '),
    )
  }
}

async function main(): Promise<void> {
  loadIntegrationTestEnvironment()
  await runCommand('docker', [
    'compose',
    '--profile',
    'test',
    'up',
    '--wait',
    'postgres-test',
    'azurite',
  ])
  const databaseURL = process.env.DATABASE_URL!
  const relationalURL = legacyBlockTestDatabaseURL(databaseURL)
  const user = decodeURIComponent(new URL(databaseURL).username)
  const legacyExists = await runDatabaseQuery(
    user,
    'postgres',
    `SELECT 1 FROM pg_database WHERE datname = '${legacyBlockTestDatabaseName}'`,
  )
  if (legacyExists.trim() !== '1') {
    await runDatabaseQuery(user, 'postgres', `CREATE DATABASE "${legacyBlockTestDatabaseName}"`)
  }
  const expectedMigrations = getExpectedMigrationNames()
  const legacyMigrationNames = getLegacyBlockMigrationNames(expectedMigrations)
  await prepareFreshTestSchema({
    expectedMigrationNames: legacyMigrationNames,
    getAppliedMigrationNames: () => getAppliedMigrationNames(relationalURL),
    migrateFresh: () => migrateLegacyTestDatabase(relationalURL, new Set(legacyMigrationNames)),
  })
  await prepareFreshTestSchema({
    expectedMigrationNames: expectedMigrations,
    getAppliedMigrationNames: () => getAppliedMigrationNames(databaseURL),
    migrateFresh: migrateFreshTestDatabase,
  })
}

async function migrateLegacyTestDatabase(
  connectionString: string,
  migrationNames: ReadonlySet<string>,
): Promise<void> {
  process.env.PAYLOAD_MIGRATING = 'true'
  const [{ getPayload }, { postgresAdapter }, { default: configPromise }, { migrations }] =
    await Promise.all([
      import('payload'),
      import('@payloadcms/db-postgres'),
      import('../src/payload.config'),
      import('../migrations'),
    ])
  const config = await configPromise
  const payload = await getPayload({
    key: 'wkf-legacy-block-tests',
    config: {
      ...config,
      typescript: { ...config.typescript, autoGenerate: false },
      db: postgresAdapter({
        push: false,
        pool: { connectionString },
      }) as unknown as typeof config.db,
    },
    disableOnInit: true,
  })
  try {
    const adapter = payload.db as unknown as PostgresAdapter
    await adapter.dropDatabase({ adapter })
    await adapter.migrate({
      migrations: migrations
        .filter(({ name }) => migrationNames.has(name))
        .map(({ name, up, down }) => ({
          name,
          up: (args) => up(args as MigrateUpArgs),
          down: (args) => down(args as MigrateDownArgs),
        })),
    })
  } finally {
    await payload.destroy()
  }
}

async function migrateFreshTestDatabase(): Promise<void> {
  process.env.PAYLOAD_MIGRATING = 'true'
  const [{ getPayload }, { default: configPromise }] = await Promise.all([
    import('payload'),
    import('../src/payload.config'),
  ])
  const payloadConfig = await configPromise
  payloadConfig.typescript.autoGenerate = false
  const payload = await getPayload({ config: payloadConfig, disableOnInit: true })

  try {
    await payload.db.migrateFresh({ forceAcceptWarning: true })
  } finally {
    await payload.destroy()
  }
}

function getExpectedMigrationNames(): string[] {
  return readdirSync(resolve(process.cwd(), 'migrations'))
    .filter((fileName) => /^\d{8}_\d{6}.*\.ts$/.test(fileName))
    .map((fileName) => fileName.replace(/\.ts$/, ''))
    .sort()
}

async function getAppliedMigrationNames(connectionString: string): Promise<string[]> {
  const databaseURL = new URL(connectionString)
  const databaseName = decodeURIComponent(databaseURL.pathname.replace(/^\//, ''))
  const databaseUser = decodeURIComponent(databaseURL.username)
  const migrationTableExists = await runDatabaseQuery(
    databaseUser,
    databaseName,
    "SELECT to_regclass('public.payload_migrations') IS NOT NULL;",
  )

  if (migrationTableExists.trim() !== 't') return []

  const output = await runDatabaseQuery(
    databaseUser,
    databaseName,
    'SELECT name FROM payload_migrations WHERE batch > 0 ORDER BY name;',
  )

  return output
    .split('\n')
    .map((migrationName) => migrationName.trim())
    .filter(Boolean)
}

function runDatabaseQuery(
  databaseUser: string,
  databaseName: string,
  query: string,
): Promise<string> {
  return runCommand(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      'postgres-test',
      'psql',
      '-U',
      databaseUser,
      '-d',
      databaseName,
      '-tAc',
      query,
    ],
    true,
  )
}

function runCommand(command: string, arguments_: string[], captureOutput = false): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, arguments_, {
      env: process.env,
      stdio: captureOutput ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    })
    let output = ''

    child.stdout?.on('data', (chunk: Buffer) => {
      output += chunk.toString()
    })
    child.on('error', reject)
    child.on('close', (exitCode) => {
      if (exitCode === 0) {
        resolvePromise(output)
        return
      }

      reject(
        new Error(`${command} ${arguments_.join(' ')} exited with code ${exitCode ?? 'unknown'}.`),
      )
    })
  })
}

const entryPoint = process.argv[1]
if (entryPoint && resolve(entryPoint) === fileURLToPath(import.meta.url)) {
  void main().then(
    () => process.exit(0),
    (error: unknown) => {
      console.error(error)
      process.exit(1)
    },
  )
}
