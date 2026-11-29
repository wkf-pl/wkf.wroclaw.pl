import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

const shellSetup = `
set -euo pipefail
application_name=wkf-prod
resource_group_name=rg-wkf-prod
migration_job_name=wkf-prod-migrate
azure_location=polandcentral
previous_revision=wkf-prod--old
target_image_reference=registry.example/wkf-online@sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
source_sha=0986388df71eca3b9baa6545a6d0aafa6fce5bd7
health_timeout_seconds=1
production_maintenance_revision=''
production_public_url=https://wkf.wroclaw.pl
production_traffic_controlled=false
MAINTENANCE_IMAGE_REFERENCE=registry.example/wkf-staging-ingress@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
source scripts/deployment/production-maintenance.sh
az() {
  case "$*" in
    *' job execution list '*) echo "\${RUNNING_MIGRATIONS:-0}" ;;
    *' revision set-mode '*) echo 'multiple' ;;
    *' ingress traffic set '*) [[ "$*" =~ ([^[:space:]]+)=100 ]]; echo "traffic \${BASH_REMATCH[1]}" ;;
    *' show '*'--query id '*) echo '/subscriptions/test/resourceGroups/test/providers/Microsoft.App/containerApps/wkf-prod' ;;
    'rest --method patch '*)
      local body="\${7}"
      if [[ "$body" == @* ]]; then
        [[ "$5" == *'?api-version=2025-07-01' ]] || return 1
        cat -- "\${body#@}"
        return
      fi
      jq -e '
        .location == "polandcentral" and
        (.properties | keys == ["template"]) and
        (.properties.template.containers | length == 1) and
        (.properties.template.containers[0] |
          .name == "maintenance" and
          .probes[0].httpGet.path == "/_ingress/ready" and
          .probes[0].httpGet.port == 3000 and
          (.env | any(.name == "INGRESS_PORT" and .value == "3000")) and
          (.env | all(has("value"))))
      ' <<<"$body" >/dev/null || return 1
      echo 'create maintenance revision' ;;
    'rest --method get '*'/revisions/wkf-prod--old?api-version=2025-07-01 --query properties.template '*)
      cat <<'JSON'
{"revisionSuffix":"old","containers":[{"name":"application","image":"old-image","env":[{"name":"PAYLOAD_SECRET","secretRef":"payload-secret"},{"name":"DEPLOYED_SOURCE_SHA","value":"old-sha"}],"probes":[{"type":"Readiness","httpGet":{"path":"/api/health","port":3000}}]}],"scale":{"minReplicas":1,"maxReplicas":1}}
JSON
      ;;
    *' revision show '*) echo 'candidate.example.test' ;;
    *' revision deactivate '*) echo 'deactivate maintenance' ;;
    *) return 1 ;;
  esac
}
deactivate_revisions_except() {
  echo "deactivate revisions except $1"
}
wait_for_ingress_response() {
  echo "check $1 $2$3"
  [[ "$2" != "\${FAIL_HOST:-}" ]]
}
`

function runMaintenanceShell(command: string) {
  return spawnSync('bash', ['-c', `${shellSetup}\n${command}`], { encoding: 'utf8' })
}

describe('production maintenance', () => {
  it('creates the application candidate from the healthy template without the maintenance container', () => {
    const result = runMaintenanceShell('create_production_release_revision release-test')

    expect(result.status, result.stderr).toBe(0)
    expect(JSON.parse(result.stdout)).toEqual({
      location: 'polandcentral',
      properties: {
        template: {
          revisionSuffix: 'release-test',
          containers: [
            {
              name: 'application',
              image:
                'registry.example/wkf-online@sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
              env: [
                { name: 'PAYLOAD_SECRET', secretRef: 'payload-secret' },
                { name: 'DEPLOYED_SOURCE_SHA', value: '0986388df71eca3b9baa6545a6d0aafa6fce5bd7' },
              ],
              probes: [{ type: 'Readiness', httpGet: { path: '/api/health', port: 3000 } }],
            },
          ],
          scale: { minReplicas: 1, maxReplicas: 1 },
        },
      },
    })
  })

  it('verifies the branded 503 on the maintenance revision and the public domain', () => {
    const result = runMaintenanceShell('begin_production_maintenance')

    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toMatch(
      /traffic wkf-prod--old\ncreate maintenance revision\ncheck 503 https:\/\/candidate\.example\.test\/\ntraffic wkf-prod--maintenance-[^\n]+\ncheck 503 https:\/\/wkf\.wroclaw\.pl\//,
    )
  })

  it('stops before switching public traffic if the candidate fails the 503 check', () => {
    const result = runMaintenanceShell(
      'FAIL_HOST=https://candidate.example.test begin_production_maintenance',
    )

    expect(result.status).toBe(1)
    expect(result.stdout).toContain('check 503 https://candidate.example.test/')
    expect(result.stdout).not.toContain('traffic wkf-prod--maintenance-')
  })

  it('does not change traffic while an earlier migration job is running', () => {
    const result = runMaintenanceShell('RUNNING_MIGRATIONS=1 begin_production_maintenance')

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('A production migration job is already running')
    expect(result.stdout).toBe('')
  })

  it('restores the original healthy revision if a deployment failed before migrations ran', () => {
    const result = runMaintenanceShell(
      'maintenance_started=false restore_production_traffic_after_failure',
    )

    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain(
      'traffic wkf-prod--old\ncheck 200 https://wkf.wroclaw.pl/api/health\ndeactivate revisions except wkf-prod--old',
    )
  })

  it('keeps the branded 503 if a deployment failed after the original revision was stopped', () => {
    const result = runMaintenanceShell(
      'maintenance_started=true production_maintenance_revision=wkf-prod--maintenance-test restore_production_traffic_after_failure',
    )

    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toBe(
      'traffic wkf-prod--maintenance-test\ncheck 503 https://wkf.wroclaw.pl/\n',
    )
  })

  it('keeps the production maintenance revision separate from the application template', () => {
    const deployment = readFileSync('scripts/deploy-azure.sh', 'utf8')
    const workflow = readFileSync('.github/workflows/deploy-production.yml', 'utf8')

    expect(deployment.indexOf('begin_production_maintenance\n')).toBeGreaterThan(0)
    expect(deployment.indexOf('begin_production_maintenance\n')).toBeLessThan(
      deployment.indexOf('deactivate_revisions_except "$production_maintenance_revision"'),
    )
    expect(deployment).toContain('create_production_release_revision "$release_suffix"')
    expect(workflow).toContain('wkf-staging-ingress:${SOURCE_SHA}')
  })
})
