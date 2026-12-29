import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  backupName,
  createOffsiteBackupFixture,
  imageReference,
  runOffsiteBackupCommand,
  sha256,
  sourceSHA,
  writeExecutable,
} from '../helpers/offsite-backup'

describe('off-site backup publication', () => {
  it('runs local validation with a container identity that exists in the image', async () => {
    const fixture = createOffsiteBackupFixture()
    const backupDirectory = join(fixture.directory, backupName)
    const identityPath = join(fixture.directory, 'identity.txt')
    const dockerArgumentsPath = join(fixture.directory, 'docker-arguments')
    mkdirSync(backupDirectory)
    writeExecutable(
      join(fixture.directory, 'bin', 'docker'),
      `#!/bin/sh
set -eu
printf '%s\n' "$@" >"$MOCK_DOCKER_ARGUMENTS"
`,
    )

    const validationResult = await runOffsiteBackupCommand(
      'bash',
      [
        'scripts/operations/validate-offsite-backup-local.sh',
        backupDirectory,
        identityPath,
        'wkf-operations:test',
      ],
      {
        ...fixture.environment,
        MOCK_DOCKER_ARGUMENTS: dockerArgumentsPath,
      },
    )

    expect(validationResult.exitCode, validationResult.stderr).toBe(0)
    const dockerArguments = readFileSync(dockerArgumentsPath, 'utf8').split('\n')
    expect(dockerArguments).toContain('--network')
    expect(dockerArguments).toContain('none')
    expect(dockerArguments).toContain('--read-only')
    expect(dockerArguments).toContain('--cap-drop')
    expect(dockerArguments).toContain('ALL')
    expect(dockerArguments).toContain('--cap-add')
    expect(dockerArguments).toContain('DAC_READ_SEARCH')
    expect(dockerArguments).toContain('--user')
    expect(dockerArguments).toContain('0:0')
    expect(dockerArguments).toContain(`${backupDirectory}:/backup:ro`)
    expect(dockerArguments).toContain(`${identityPath}:/run/age/identity.txt:ro`)
  })

  it('backs up every blob and publishes a verifiable encrypted manifest', async () => {
    const fixture = createOffsiteBackupFixture()

    const backupResult = await runOffsiteBackupCommand(
      'bash',
      ['scripts/operations/backup-offsite.sh'],
      fixture.environment,
    )

    expect(backupResult.exitCode, `${backupResult.stderr}\n${backupResult.stdout}`).toBe(0)
    expect(backupResult.stderr).toContain(`/${backupName}/database.dump.age (25 bytes)`)
    const backupDirectory = join(fixture.remoteRoot, backupName)
    expect(existsSync(backupDirectory)).toBe(true)
    expect(existsSync(join(backupDirectory, '.complete'))).toBe(true)

    const manifest = JSON.parse(readFileSync(join(backupDirectory, 'manifest.json.age'), 'utf8'))
    expect(manifest).toMatchObject({
      backupName,
      blobCount: 2,
      deployedSourceSha: sourceSHA,
      formatVersion: 3,
      imageReference,
      operationsImageReference: `wkf.azurecr.io/wkf-operations@sha256:${'c'.repeat(64)}`,
      signingKeyFingerprint: expect.stringMatching(/^SHA256:/),
      uniqueBlobCount: 2,
    })
    expect(manifest.migrationState).toEqual([
      expect.objectContaining({ batch: 1, name: '20261019_test' }),
    ])
    expect(manifest.blobs).toHaveLength(2)
    expect(manifest.blobs.map((entry: { name: string }) => entry.name)).toEqual([
      'first.txt',
      'second.txt',
    ])
    expect(manifest.blobs[0]).toMatchObject({ sha256: sha256('first blob'), size: 10 })
    expect(readdirSync(join(backupDirectory, 'blobs'))).toHaveLength(2)
    const storageManifest = JSON.parse(
      readFileSync(join(backupDirectory, 'storage-manifest.json'), 'utf8'),
    )
    expect(storageManifest).toMatchObject({
      backupName,
      formatVersion: 1,
      objectCount: 2,
    })
    expect(storageManifest.objects).toHaveLength(2)
    expect(existsSync(join(backupDirectory, 'storage-manifest.json.sig'))).toBe(true)

    const validationResult = await runOffsiteBackupCommand(
      'bash',
      ['scripts/operations/validate-offsite-backup.sh', backupDirectory],
      {
        ...fixture.environment,
        AGE_IDENTITY_FILE: join(fixture.directory, 'identity.txt'),
      },
    )

    expect(validationResult.exitCode).toBe(0)
    expect(validationResult.stdout).toContain(
      `Backup validation succeeded: ${backupName} (2 blobs)`,
    )
  })

  it('uploads one encrypted object for content shared by multiple blob names', async () => {
    const fixture = createOffsiteBackupFixture()
    writeFileSync(join(fixture.environment.MOCK_BLOB_DIRECTORY!, 'second.txt'), 'first blob')

    const backupResult = await runOffsiteBackupCommand(
      'bash',
      ['scripts/operations/backup-offsite.sh'],
      fixture.environment,
    )

    expect(backupResult.exitCode, `${backupResult.stderr}\n${backupResult.stdout}`).toBe(0)
    const backupDirectory = join(fixture.remoteRoot, backupName)
    const manifest = JSON.parse(readFileSync(join(backupDirectory, 'manifest.json.age'), 'utf8'))
    expect(manifest).toMatchObject({ blobCount: 2, uniqueBlobCount: 1 })
    expect(
      new Set(manifest.blobs.map((entry: { archiveFile: string }) => entry.archiveFile)),
    ).toEqual(new Set([`blobs/${sha256('first blob')}.age`]))
    expect(readdirSync(join(backupDirectory, 'blobs'))).toHaveLength(1)

    const validationResult = await runOffsiteBackupCommand(
      'bash',
      ['scripts/operations/validate-offsite-backup.sh', backupDirectory],
      {
        ...fixture.environment,
        AGE_IDENTITY_FILE: join(fixture.directory, 'identity.txt'),
      },
    )
    expect(validationResult.exitCode, validationResult.stderr).toBe(0)
  })

  it('captures every production blob before attempting the first off-site upload', async () => {
    const fixture = createOffsiteBackupFixture()
    const capturedBlobs = join(fixture.directory, 'captured-blobs')

    const result = await runOffsiteBackupCommand('bash', ['scripts/operations/backup-offsite.sh'], {
      ...fixture.environment,
      MOCK_CAPTURED_BLOBS: capturedBlobs,
      MOCK_FTPS_EXIT_CODE: '28',
      MOCK_FTPS_FAIL_PATTERN: '/database.dump.age',
    })

    expect(result.exitCode).toBe(28)
    expect(existsSync(capturedBlobs), 'FTPS must run only after capture').toBe(true)
    expect(readFileSync(capturedBlobs, 'utf8').trim().split('\n')).toEqual([
      'first.txt',
      'second.txt',
    ])
  })

  it('logs a failed transfer without credentials and leaves the backup incomplete', async () => {
    const fixture = createOffsiteBackupFixture()
    const password = 'fake-password.[a]*\\&"'

    const backupResult = await runOffsiteBackupCommand(
      'bash',
      ['scripts/operations/backup-offsite.sh'],
      {
        ...fixture.environment,
        FTPS_PASSWORD: password,
        MOCK_FTPS_EXIT_CODE: '18',
        MOCK_FTPS_FAIL_PATTERN: '/blobs/',
      },
    )

    const archiveFile = `${sha256('first blob')}.age`
    expect(backupResult.exitCode).toBe(18)
    expect(backupResult.stderr).toContain(`/${backupName}/blobs/${archiveFile} (10 bytes)`)
    expect(backupResult.stderr).toContain(`> STOR ${archiveFile}`)
    expect(backupResult.stderr).toContain(
      '< 451 Requested action aborted: local error in processing.',
    )
    expect(backupResult.stderr).toContain('> PASS [REDACTED]')
    expect(backupResult.stderr).toContain('< 230 Authentication accepted for [REDACTED]')
    expect(backupResult.stderr).not.toContain(password)
    expect(backupResult.stdout).not.toContain(password)
    expect(existsSync(join(fixture.remoteRoot, backupName))).toBe(true)
    expect(existsSync(join(fixture.remoteRoot, backupName, '.complete'))).toBe(false)
  })

  it('waits for production recovery approval before attempting FTPS', async () => {
    const fixture = createOffsiteBackupFixture()
    const approvalTrace = join(fixture.directory, 'approval-trace')
    writeExecutable(join(fixture.directory, 'bin', 'sleep'), '#!/bin/sh\nexit 0\n')

    const result = await runOffsiteBackupCommand('bash', ['scripts/operations/backup-offsite.sh'], {
      ...fixture.environment,
      BACKUP_PUBLICATION_URL: 'https://backup-approval.test/_ingress/ready',
      MOCK_APPROVAL_TRACE: approvalTrace,
      MOCK_FTPS_EXIT_CODE: '28',
      MOCK_FTPS_FAIL_PATTERN: '/database.dump.age',
    })

    expect(result.exitCode).toBe(28)
    expect(
      result.stdout
        .split('\n')
        .map((line) => line.slice(line.indexOf(' ') + 1))
        .filter((line) => line === `WKF_OFFSITE_BACKUP_CAPTURE_READY ${backupName}`),
    ).toHaveLength(2)
    expect(readFileSync(approvalTrace, 'utf8').trim().split('\n')).toEqual([
      'waiting',
      'approved',
      'upload',
    ])
  })

  it('neither confirms capture nor attempts publication after a failed blob read', async () => {
    const fixture = createOffsiteBackupFixture()
    const approvalTrace = join(fixture.directory, 'approval-trace')

    const result = await runOffsiteBackupCommand('bash', ['scripts/operations/backup-offsite.sh'], {
      ...fixture.environment,
      BACKUP_PUBLICATION_URL: 'https://backup-approval.test/_ingress/ready',
      MOCK_APPROVAL_TRACE: approvalTrace,
      MOCK_UNREADABLE_BLOB: 'second.txt',
    })

    expect(result.exitCode).toBe(19)
    expect(result.stdout).not.toContain('WKF_OFFSITE_BACKUP_CAPTURE_READY')
    expect(existsSync(approvalTrace)).toBe(false)
    expect(readdirSync(fixture.remoteRoot)).toEqual([])
  })
})
