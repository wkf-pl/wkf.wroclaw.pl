#!/usr/bin/env bash

set -Eeuo pipefail

scripts_directory="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
source "$scripts_directory/staging-ingress-mode.sh"
source "$scripts_directory/deployment/production-maintenance.sh"

resource_group_name='rg-wkf-prod'
application_name='wkf-prod'
azure_location='polandcentral'
migration_job_name='wkf-prod-migrate'
production_public_url='https://wkf.wroclaw.pl'
health_timeout_seconds=180
production_maintenance_revision=''
production_maintenance_suffix="maintenance-${BACKUP_JOB_NAME:?BACKUP_JOB_NAME is required}"
previous_revision="${ACTIVE_REVISION:?ACTIVE_REVISION is required}"

wait_for_capture() {
  local execution_name="$1"
  local capture_marker="WKF_OFFSITE_BACKUP_CAPTURE_READY ${BACKUP_NAME:?BACKUP_NAME is required}"
  local execution_status logs
  local status_errors=0
  local deadline=$((SECONDS + 1800))

  while ((SECONDS < deadline)); do
    if ! execution_status="$(timeout 25s az containerapp job execution show \
      --resource-group "$resource_group_name" --name "$BACKUP_JOB_NAME" \
      --job-execution-name "$execution_name" --query properties.status --output tsv)"; then
      status_errors=$((status_errors + 1))
      if ((status_errors >= 3)); then
        echo 'Lost access to Azure backup execution status during capture.' >&2
        return 1
      fi
      sleep 5
      continue
    fi
    status_errors=0
    case "$execution_status" in
      Failed | Stopped | Degraded | Succeeded)
        echo "Backup execution ended with status $execution_status before capture was confirmed." >&2
        return 1
        ;;
    esac
    logs="$(timeout 20s az containerapp job logs show \
      --resource-group "$resource_group_name" --name "$BACKUP_JOB_NAME" \
      --execution "$execution_name" --container backup --tail 20 --format json 2>/dev/null || true)"
    if jq --exit-status --slurp --arg marker "$capture_marker" \
      'any(.[]; ((.Log // "") | sub("^(F )?(INFO )?"; "")) == $marker)' <<<"$logs" >/dev/null 2>&1; then
      echo 'PostgreSQL and Blob Storage capture completed.'
      return 0
    fi
    sleep 5
  done

  echo 'Could not confirm backup capture within 30 minutes.' >&2
  return 1
}

case "${1:?Expected capture or restore}" in
  capture)
    # Production must have a single writable revision before switching its public traffic.
    active_revisions="$(az containerapp revision list --resource-group "$resource_group_name" \
      --name "$application_name" --query '[?properties.active].name' --output tsv)"
    if [[ "$active_revisions" != "$previous_revision" || "$(get_production_routed_revision)" != "$previous_revision" ]]; then
      echo 'Production no longer has the expected single active revision serving traffic.' >&2
      exit 1
    fi

    begin_production_maintenance
    az containerapp revision deactivate --resource-group "$resource_group_name" \
      --name "$application_name" --revision "$previous_revision" --output none

    replica_deadline=$((SECONDS + 120))
    while true; do
      if [[ "$(az containerapp replica list --resource-group "$resource_group_name" \
        --name "$application_name" --revision "$previous_revision" --query 'length(@)' --output tsv)" == 0 ]]; then
        break
      fi
      if ((SECONDS >= replica_deadline)); then
        echo 'Production replicas did not stop before the backup deadline.' >&2
        exit 1
      fi
      sleep 5
    done

    execution_name="$(az containerapp job start --resource-group "$resource_group_name" \
      --name "$BACKUP_JOB_NAME" --query name --output tsv)"
    if [[ -z "$execution_name" ]]; then
      echo 'Azure did not return a backup execution name.' >&2
      exit 1
    fi
    printf 'execution_name=%s\n' "$execution_name" >>"${GITHUB_OUTPUT:?GITHUB_OUTPUT is required}"
    wait_for_capture "$execution_name"
    ;;
  restore)
    bash "$scripts_directory/ensure-containerapp-revision-active.sh" "$resource_group_name" "$application_name" "$previous_revision"

    if [[ "$(get_production_routed_revision)" != "$previous_revision" ]]; then
      revision_host="$(production_revision_host "$previous_revision")"
      wait_for_ingress_response 200 "https://$revision_host" /api/health
      set_production_revision_traffic "$previous_revision"
    fi

    wait_for_ingress_response 200 "$production_public_url" /api/health
    wait_for_ingress_response 200 "$production_public_url" /api/health/live
    wait_for_ingress_response 200 "$production_public_url" /
    wait_for_ingress_response 200 "$production_public_url" /admin
    ;;
  *)
    echo "Unknown production backup operation: $1" >&2
    exit 1
    ;;
esac
