import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  backupName,
  createOffsiteBackupFixture,
  runOffsiteBackupCommand,
  writeExecutable,
} from '../helpers/offsite-backup'

describe('production backup traffic', () => {
  it.each(['ready', 'failed', 'expired'])(
    'restores public traffic after capture status %s',
    async (captureStatus) => {
      const fixture = createOffsiteBackupFixture()
      const activeRevision = 'wkf-prod--release-fixture'
      const backupJobName = 'wkf-backup-fixture'
      const maintenanceRevision = `wkf-prod--maintenance-${backupJobName}`
      const trafficPath = join(fixture.directory, 'traffic')
      const activePath = join(fixture.directory, 'active')
      const commandLog = join(fixture.directory, 'commands')
      const outputs = join(fixture.directory, 'outputs')
      writeFileSync(trafficPath, activeRevision)
      writeFileSync(activePath, 'true')
      writeExecutable(join(fixture.directory, 'bin', 'sleep'), '#!/bin/sh\nexit 0\n')
      writeExecutable(
        join(fixture.directory, 'bin', 'az'),
        `#!/bin/bash
set -eu
case "$*" in
  'containerapp revision list '*trafficWeight*) cat "$MOCK_TRAFFIC" ;;
  'containerapp revision list '*) echo "$ACTIVE_REVISION" ;;
  'containerapp job execution list '*) echo 0 ;;
  'containerapp revision set-mode '* | 'rest --method patch '*) ;;
  'containerapp show '*) echo /test/containerApps/wkf-prod ;;
  'containerapp ingress traffic set '*)
    revision_weight="\${!#}"
    for argument in "$@"; do
      if [[ "$argument" == *=100 ]]; then revision_weight="$argument"; fi
    done
    revision="\${revision_weight%=100}"
    printf '%s' "$revision" >"$MOCK_TRAFFIC"
    echo "traffic $revision" >>"$MOCK_COMMAND_LOG"
    ;;
  'containerapp revision show '*properties.fqdn*)
    if [[ "$*" == *"wkf-prod--maintenance-$BACKUP_JOB_NAME"* ]]; then
      echo maintenance.fixture.test
    else
      [[ "$(cat "$MOCK_ACTIVE")" == true ]] || exit 1
      echo origin.fixture.test
    fi
    ;;
  'containerapp revision show '*properties.active*) cat "$MOCK_ACTIVE" ;;
  'containerapp revision deactivate '*)
    [[ "$(cat "$MOCK_TRAFFIC")" == "wkf-prod--maintenance-$BACKUP_JOB_NAME" ]] || exit 1
    printf false >"$MOCK_ACTIVE"
    echo 'application stopped' >>"$MOCK_COMMAND_LOG"
    ;;
  'containerapp revision activate '*)
    printf true >"$MOCK_ACTIVE"
    echo 'application active' >>"$MOCK_COMMAND_LOG"
    ;;
  'containerapp replica list '*) echo 0 ;;
  'containerapp job start '*)
    [[ "$(cat "$MOCK_ACTIVE")" == false ]] || exit 1
    echo 'capture started' >>"$MOCK_COMMAND_LOG"
    echo backup-execution
    ;;
  'containerapp job execution show '*)
    case "$MOCK_CAPTURE_STATUS" in
      ready) echo Running ;;
      failed) echo Failed ;;
      expired) echo 'AADSTS700024: Client assertion expired.' >&2; exit 1 ;;
    esac
    ;;
  'containerapp job logs show '*)
    printf '{"Log":"F WKF_OFFSITE_BACKUP_CAPTURE_READY %s"}\\n' "$BACKUP_NAME"
    ;;
  *) exit 2 ;;
esac
`,
      )
      writeExecutable(
        join(fixture.directory, 'bin', 'curl'),
        `#!/bin/bash
set -eu
url="\${!#}"
for ((index = 1; index < $#; index++)); do
  if [[ "\${!index}" == --output ]]; then
    output_index=$((index + 1))
    output_path="\${!output_index}"
  fi
done
if [[ "$url" == https://maintenance.fixture.test/* ]] ||
   [[ "$url" == https://wkf.wroclaw.pl/* && "$(cat "$MOCK_TRAFFIC")" != "$ACTIVE_REVISION" ]]; then
  printf '%s' 'httpErrorCode">503< mailto:webmaster@wkf.wroclaw.pl' >"$output_path"
  status=503
else
  [[ "$(cat "$MOCK_ACTIVE")" == true ]] || exit 1
  status=200
fi
echo "$status $url" >>"$MOCK_COMMAND_LOG"
printf '%s' "$status"
`,
      )

      const environment = {
        ...fixture.environment,
        ACTIVE_REVISION: activeRevision,
        BACKUP_JOB_NAME: backupJobName,
        BACKUP_NAME: backupName,
        GITHUB_OUTPUT: outputs,
        MAINTENANCE_IMAGE_REFERENCE: `wkf.azurecr.io/wkf-staging-ingress@sha256:${'d'.repeat(64)}`,
        MOCK_ACTIVE: activePath,
        MOCK_CAPTURE_STATUS: captureStatus,
        MOCK_COMMAND_LOG: commandLog,
        MOCK_TRAFFIC: trafficPath,
      }
      const script = 'scripts/deployment/production-backup.sh'
      const capture = await runOffsiteBackupCommand('bash', [script, 'capture'], environment)
      expect(capture.exitCode, capture.stderr).toBe(captureStatus === 'ready' ? 0 : 1)
      if (captureStatus === 'expired') {
        expect(capture.stderr).toContain('AADSTS700024')
      }
      expect(readFileSync(outputs, 'utf8')).toBe('execution_name=backup-execution\n')
      expect(readFileSync(trafficPath, 'utf8')).toBe(maintenanceRevision)

      const recovery = await runOffsiteBackupCommand('bash', [script, 'restore'], environment)
      expect(recovery.exitCode, recovery.stderr).toBe(0)
      expect(readFileSync(trafficPath, 'utf8')).toBe(activeRevision)
      expect(readFileSync(activePath, 'utf8')).toBe('true')
      expect(readFileSync(commandLog, 'utf8').trim().split('\n')).toEqual([
        `traffic ${activeRevision}`,
        '503 https://maintenance.fixture.test/',
        `traffic ${maintenanceRevision}`,
        '503 https://wkf.wroclaw.pl/',
        'application stopped',
        'capture started',
        'application active',
        '200 https://origin.fixture.test/api/health',
        `traffic ${activeRevision}`,
        '200 https://wkf.wroclaw.pl/api/health',
        '200 https://wkf.wroclaw.pl/api/health/live',
        '200 https://wkf.wroclaw.pl/',
        '200 https://wkf.wroclaw.pl/admin',
      ])
    },
  )
})
