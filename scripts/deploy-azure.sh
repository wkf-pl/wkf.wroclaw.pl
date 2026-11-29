#!/usr/bin/env bash

# Deploys an immutable application image and optional infrastructure or migrations to Azure.

set -Eeuo pipefail

target_environment="${1:?Usage: deploy-azure.sh <staging|prod> <image-reference> [--maintenance] [--provision|--provision-only]}"
target_image_reference="${2:?Usage: deploy-azure.sh <staging|prod> <image-reference> [--maintenance] [--provision|--provision-only]}"
shift 2

provision_infrastructure=false
provision_only=false
run_migrations=false

for deployment_option in "$@"; do
  case "$deployment_option" in
    --maintenance)
      run_migrations=true
      ;;
    --provision)
      provision_infrastructure=true
      ;;
    --provision-only)
      provision_infrastructure=true
      provision_only=true
      ;;
    *)
      echo "Unknown deployment option: $deployment_option" >&2
      exit 1
      ;;
  esac
done

if [[ "$target_environment" != "staging" && "$target_environment" != "prod" ]]; then
  echo "Target environment must be staging or prod." >&2
  exit 1
fi

source_sha="${SOURCE_SHA:-}"
if [[ -z "$source_sha" ]]; then
  source_sha="$(git rev-parse HEAD)"
fi

if [[ ! "$source_sha" =~ ^[a-f0-9]{40}$ ]]; then
  echo "SOURCE_SHA must be a full Git commit SHA." >&2
  exit 1
fi

health_timeout_seconds="${DEPLOYMENT_HEALTH_TIMEOUT_SECONDS:-600}"
if [[ ! "$health_timeout_seconds" =~ ^[1-9][0-9]*$ ]]; then
  echo "DEPLOYMENT_HEALTH_TIMEOUT_SECONDS must be a positive integer." >&2
  exit 1
fi

if [[ "$target_environment" == "prod" ]]; then
  migration_timeout_seconds="${MIGRATION_TIMEOUT_SECONDS:-3600}"
else
  migration_timeout_seconds="${MIGRATION_TIMEOUT_SECONDS:-1800}"
fi
if [[ ! "$migration_timeout_seconds" =~ ^[1-9][0-9]*$ ]]; then
  echo "MIGRATION_TIMEOUT_SECONDS must be a positive integer." >&2
  exit 1
fi

azure_location="${AZURE_LOCATION:-polandcentral}"
resource_prefix="${AZURE_RESOURCE_PREFIX:-wkf}"
resource_group_name="rg-${resource_prefix}-${target_environment}"
application_name="${resource_prefix}-${target_environment}"
migration_job_name="${resource_prefix}-${target_environment}-migrate"
parameter_file="infra/azure/environments/${target_environment}.bicepparam"
previous_revision=""
previous_image_reference=""
previous_source_sha=""
backup_name="not-requested"
maintenance_started=false
staging_ingress_in_maintenance=false
production_public_url='https://wkf.wroclaw.pl'
production_maintenance_revision=''
production_traffic_controlled=false
source scripts/staging-ingress-mode.sh
migration_completed=false
application_update_started=false

deployment_scripts_directory="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/deployment" && pwd)"
source "$deployment_scripts_directory/migrations.sh"
source "$deployment_scripts_directory/revisions.sh"
source "$deployment_scripts_directory/production-maintenance.sh"

rollback_deployment() {
  local failure_status=$?

  trap - ERR
  set +e

  if [[ "$production_traffic_controlled" == "true" ]]; then
    if ! restore_production_traffic_after_failure; then
      echo 'Could not verify production traffic after the failed deployment.' >&2
    fi
    if [[ "$maintenance_started" == "true" ]]; then
      echo 'Production maintenance remains in place until the database and a candidate revision are verified.' >&2
    fi
    exit "$failure_status"
  fi

  echo "Deployment failed. Starting automatic rollback." >&2

  if [[ "$migration_completed" == "true" ]]; then
    if ! run_migration_job "migrate:down"; then
      echo "Automatic database rollback failed. The previous revision will not be activated against an incompatible schema." >&2
      exit "$failure_status"
    fi
  fi

  if [[ "$maintenance_started" == "true" || "$application_update_started" == "true" ]]; then
    if ! restore_previous_revision; then
      echo "Automatic application rollback failed. Restore the previous revision manually: $previous_revision" >&2
      exit "$failure_status"
    fi
  fi

  if [[ "$staging_ingress_in_maintenance" == "true" ]]; then
    local origin_host
    origin_host="$(az containerapp show --resource-group "$resource_group_name" --name "$application_name" \
      --query properties.configuration.ingress.fqdn --output tsv)"
    if [[ -n "$origin_host" ]] && wait_for_ingress_response 200 "https://$origin_host" /api/health; then
      set_staging_ingress_mode 0 || echo 'Could not restore traffic through staging ingress.' >&2
    fi
  fi

  exit "$failure_status"
}

trap rollback_deployment ERR

application_exists=false
if az containerapp show \
  --name "$application_name" \
  --resource-group "$resource_group_name" \
  --output none 2>/dev/null; then
  application_exists=true
  if [[ "$target_environment" == "prod" ]]; then
    previous_revision="$(get_production_routed_revision)"
    if [[ "$previous_revision" == "${application_name}"--maintenance-* ]]; then
      if [[ "$provision_infrastructure" == "true" ]]; then
        echo 'Production is in maintenance. Resume deployment without infrastructure provisioning.' >&2
        exit 1
      fi
      production_maintenance_revision="$previous_revision"
      previous_revision="$(az containerapp revision show --name "$application_name" --resource-group "$resource_group_name" \
        --revision "$production_maintenance_revision" \
        --query "properties.template.containers[0].env[?name=='WKF_PREVIOUS_REVISION'] | [0].value" --output tsv)"
      if [[ "$previous_revision" != "${application_name}"--* || "$previous_revision" == "${application_name}"--maintenance-* ]]; then
        echo 'Could not identify the application revision behind production maintenance.' >&2
        exit 1
      fi
      previous_revision_active="$(az containerapp revision show --name "$application_name" --resource-group "$resource_group_name" \
        --revision "$previous_revision" --query properties.active --output tsv)"
      if [[ "${previous_revision_active,,}" != "true" ]]; then
        if [[ "$run_migrations" != "true" ]]; then
          echo 'Production is in maintenance and may have unapplied migrations. Resume with --maintenance.' >&2
          exit 1
        fi
        maintenance_started=true
      fi
      production_traffic_controlled=true
    fi

    production_revision_mode="$(az containerapp show --name "$application_name" --resource-group "$resource_group_name" \
      --query properties.configuration.activeRevisionsMode --output tsv)"
    if [[ "${production_revision_mode,,}" == "multiple" ]]; then
      production_traffic_controlled=true
    fi
  else
    previous_revision="$(get_active_revision)"
  fi

  if [[ -z "$previous_revision" ]]; then
    echo "The application exists but has no active revision to use as a rollback point." >&2
    exit 1
  fi

  previous_image_reference="$(get_revision_image "$previous_revision")"
  previous_source_sha="$(get_revision_source_sha "$previous_revision")"
  echo "Recorded active revision before deployment: $previous_revision"
fi

if [[ "$target_environment" == "staging" && "$application_exists" == "true" && "$provision_only" == "false" ]]; then
  staging_ingress_in_maintenance=true
  set_staging_ingress_mode 1
fi

if [[ "$provision_infrastructure" == "true" ]]; then
  if [[ "$application_exists" == "true" ]]; then
    if [[ "$run_migrations" == "true" ]]; then
      infrastructure_image_reference="$previous_image_reference"
      infrastructure_source_sha="$previous_source_sha"
    else
      infrastructure_image_reference="$target_image_reference"
      infrastructure_source_sha="$source_sha"
      application_update_started=true
    fi
    deploy_application=true
  else
    infrastructure_image_reference="$target_image_reference"
    infrastructure_source_sha="$source_sha"
    deploy_application=false
  fi

  export IMAGE_REFERENCE="$infrastructure_image_reference"

  az deployment group create \
    --name "${resource_prefix}-${target_environment}-infrastructure" \
    --resource-group "$resource_group_name" \
    --template-file infra/azure/main.bicep \
    --parameters "$parameter_file" \
    --parameters customDomainCertificateId="${CUSTOM_DOMAIN_CERTIFICATE_ID:-}" redirectDomainCertificateId="${REDIRECT_DOMAIN_CERTIFICATE_ID:-}" deployApplication="$deploy_application" location="$azure_location" resourcePrefix="$resource_prefix" sourceSha="$infrastructure_source_sha" \
    --output none

  postgres_server_name="$(az postgres flexible-server list \
    --resource-group "$resource_group_name" \
    --query '[0].name' \
    --output tsv)"
  postgres_restart_pending=false
  for postgres_parameter_name in shared_preload_libraries max_locks_per_transaction; do
    parameter_restart_pending="$(az postgres flexible-server parameter show \
      --resource-group "$resource_group_name" \
      --server-name "$postgres_server_name" \
      --name "$postgres_parameter_name" \
      --query isConfigPendingRestart \
      --output tsv)"
    if [[ "$parameter_restart_pending" == 'true' ]]; then
      echo "PostgreSQL parameter requires restart in $target_environment: $postgres_parameter_name"
      postgres_restart_pending=true
    fi
  done
  if [[ "$postgres_restart_pending" == 'true' ]]; then
    echo "Restarting $target_environment PostgreSQL to activate pending static parameters."
    az postgres flexible-server restart \
      --resource-group "$resource_group_name" \
      --name "$postgres_server_name" \
      --output none
  fi

  if [[ "$provision_only" == "true" ]]; then
    trap - ERR
    echo "Infrastructure provisioning completed without starting the application: $resource_group_name"
    exit 0
  fi
elif [[ "$application_exists" != "true" ]]; then
  if [[ "$target_environment" != "prod" ]] || ! az containerapp job show --name "$migration_job_name" --resource-group "$resource_group_name" --output none 2>/dev/null; then
    echo "The application does not exist. Re-run the deployment with --provision." >&2
    exit 1
  fi
  echo 'Continuing the prepared production launch after infrastructure provisioning and role bootstrap.'
fi

if [[ "$run_migrations" == "true" ]]; then
  postgres_server_name="$(az postgres flexible-server list \
    --resource-group "$resource_group_name" \
    --query '[0].name' \
    --output tsv)"

  if [[ -z "$postgres_server_name" ]]; then
    echo "Could not resolve the PostgreSQL Flexible Server for $target_environment." >&2
    exit 1
  fi

  postgres_sku_tier="$(az postgres flexible-server show \
    --resource-group "$resource_group_name" \
    --name "$postgres_server_name" \
    --query 'sku.tier' \
    --output tsv)"

  if [[ "$postgres_sku_tier" == "Burstable" ]]; then
    backup_name="automatic-backups-only"
    echo "Skipping on-demand backup for Burstable PostgreSQL; automatic backups remain enabled."
  else
    backup_name="predeploy-${target_environment}-$(date -u +%Y%m%dT%H%M%SZ)"
    az postgres flexible-server backup create \
      --resource-group "$resource_group_name" \
      --server-name "$postgres_server_name" \
      --name "$backup_name" \
      --output none
    echo "Created on-demand database backup: $backup_name"
  fi

  if [[ "$application_exists" == "true" ]]; then
    if [[ "$target_environment" == "prod" ]]; then
      begin_production_maintenance
    fi
    maintenance_started=true
    deactivate_revisions_except "$production_maintenance_revision"
    if [[ "$staging_ingress_in_maintenance" == "true" ]]; then
      wait_for_ingress_response 503 "$(staging_ingress_url)" /
    fi
    echo "Maintenance mode started after deactivating active revisions."
  fi

  run_migration_job "migrate"
  if ! verify_applied_migrations; then
    echo 'Deployment stopped before opening traffic. The database schema must be verified before reactivating the application.' >&2
    exit 1
  fi
  migration_completed=true
  if [[ "$target_environment" == "prod" ]]; then
    if [[ -z "${OPERATIONS_IMAGE_REFERENCE:-}" ]]; then
      echo 'OPERATIONS_IMAGE_REFERENCE is required to reconcile production grants.' >&2
      exit 1
    fi
    bash scripts/run-production-database-operation.sh reconcile-grants "$OPERATIONS_IMAGE_REFERENCE"
  fi
elif [[ "$target_environment" == "prod" && "$application_exists" == "true" ]]; then
  begin_production_maintenance
  echo 'Database migrations were skipped.'
else
  echo "No migration changes detected; database maintenance was skipped."
fi

application_update_started=true

if [[ "$application_exists" == "false" ]]; then
  export IMAGE_REFERENCE="$target_image_reference"

  az deployment group create \
    --name "${resource_prefix}-${target_environment}-application" \
    --resource-group "$resource_group_name" \
    --template-file infra/azure/main.bicep \
    --parameters "$parameter_file" \
    --parameters customDomainCertificateId="${CUSTOM_DOMAIN_CERTIFICATE_ID:-}" redirectDomainCertificateId="${REDIRECT_DOMAIN_CERTIFICATE_ID:-}" deployApplication=true location="$azure_location" resourcePrefix="$resource_prefix" sourceSha="$source_sha" \
    --output none
elif [[ "$production_traffic_controlled" == "true" ]]; then
  release_suffix="release-$(date -u +%Y%m%d%H%M%S)-${RANDOM}"
  az containerapp revision copy \
    --name "$application_name" \
    --resource-group "$resource_group_name" \
    --from-revision "$previous_revision" \
    --container-name application \
    --image "$target_image_reference" \
    --set-env-vars "DEPLOYED_SOURCE_SHA=$source_sha" \
    --revision-suffix "$release_suffix" \
    --output none
else
  revision_options=()
  if [[ "$staging_ingress_in_maintenance" == "true" ]]; then
    # Container Apps can treat redeploying the same image and commit as a no-op.
    revision_options+=(--revision-suffix "maintenance-$(date -u +%Y%m%d%H%M%S)-${RANDOM}")
  fi
  az containerapp update \
    --name "$application_name" \
    --resource-group "$resource_group_name" \
    --image "$target_image_reference" \
    --set-env-vars "DEPLOYED_SOURCE_SHA=$source_sha" \
    "${revision_options[@]}" \
    --output none
fi

application_fqdn="$(az containerapp show \
  --name "$application_name" \
  --resource-group "$resource_group_name" \
  --query properties.configuration.ingress.fqdn \
  --output tsv)"

if [[ "$production_traffic_controlled" == "true" ]]; then
  candidate_revision="${application_name}--${release_suffix}"
  application_fqdn="$(production_revision_host "$candidate_revision")"
elif [[ "$target_environment" == "staging" ]]; then
  candidate_revision="$(get_latest_revision)"
  if [[ -z "$candidate_revision" || "$(get_revision_image "$candidate_revision")" != "$target_image_reference" ]]; then
    echo 'Could not identify the staging revision for the requested image.' >&2
    false
  fi
  candidate_fqdn="$(az containerapp revision show --name "$application_name" \
    --resource-group "$resource_group_name" --revision "$candidate_revision" \
    --query properties.fqdn --output tsv)"
  if [[ -z "$candidate_fqdn" ]]; then
    echo "Staging revision has no direct hostname: $candidate_revision" >&2
    false
  fi
  application_fqdn="$candidate_fqdn"
fi

read_http_status() {
  local route="$1"

  curl --connect-timeout 3 --max-time 8 --silent --output /dev/null --write-out '%{http_code}' \
    "https://${application_fqdn}${route}" || true
}

health_deadline=$((SECONDS + health_timeout_seconds))
health_check_attempt=0
expected_root_status="200"
expected_admin_status="200"
expected_robots_status="200"
if [[ "$target_environment" == 'prod' ]]; then
  expected_robots_directive='Allow: /'
else
  expected_robots_directive='Disallow: /'
fi

while ((SECONDS < health_deadline)); do
  health_check_attempt=$((health_check_attempt + 1))
  health_status="$(read_http_status '/api/health')"

  if [[ "$health_status" == "200" ]]; then
    liveness_status="$(read_http_status '/api/health/live')"
  else
    liveness_status="skipped"
  fi

  if [[ "$liveness_status" == "200" ]]; then
    root_status="$(read_http_status '/')"
    admin_status="$(read_http_status '/admin')"
  else
    root_status="skipped"
    admin_status="skipped"
  fi

  echo "Deployment check ${health_check_attempt}: /api/health=${health_status:-000} (expected 200) /api/health/live=${liveness_status:-000} (expected 200) /=${root_status:-000} (expected ${expected_root_status}) /admin=${admin_status:-000} (expected ${expected_admin_status})"

  health_check_succeeded=false
  if [[ "$health_status" == "200" && "$liveness_status" == "200" && "$root_status" == "$expected_root_status" && "$admin_status" == "$expected_admin_status" ]]; then
    health_check_succeeded=true
    robots_status="$(read_http_status '/robots.txt')"
    echo "Deployment check ${health_check_attempt}: /robots.txt=${robots_status:-000} (expected ${expected_robots_status})"

    if [[ "$robots_status" != "$expected_robots_status" ]]; then
      health_check_succeeded=false
    elif [[ "$expected_robots_status" == "200" ]]; then
      robots_content="$(curl --connect-timeout 3 --max-time 8 --silent "https://${application_fqdn}/robots.txt" || true)"
      echo "Deployment check ${health_check_attempt}: /robots.txt content expected to include ${expected_robots_directive}"

      if ! grep --fixed-strings --line-regexp "$expected_robots_directive" <<<"$robots_content" >/dev/null; then
        health_check_succeeded=false
      fi
    fi
  fi

  if [[ "$health_check_succeeded" == "true" ]]; then
    if [[ "$target_environment" == "staging" || -n "$production_maintenance_revision" ]]; then
      if ! check_deployed_listing_page "https://$application_fqdn"; then
        echo "Deployment check ${health_check_attempt}: /aktualnosci did not render a CMS listing on $candidate_revision." >&2
        sleep 5
        continue
      fi
      echo "Verified CMS listing: https://$application_fqdn/aktualnosci"
    fi
    if [[ "$production_traffic_controlled" == "true" ]]; then
      finish_production_traffic "$candidate_revision"
      trap - ERR
      if ! az containerapp revision set-mode --name "$application_name" --resource-group "$resource_group_name" \
        --mode single --output none; then
        echo 'Production traffic is healthy on the candidate. Could not return Container Apps to single revision mode.' >&2
      fi
      if ! deactivate_revisions_except "$candidate_revision"; then
        echo 'Production traffic is healthy on the candidate. Could not deactivate the unused revisions.' >&2
      fi
    else
      trap - ERR
    fi
    if [[ "$staging_ingress_in_maintenance" == "true" ]]; then
      set_staging_ingress_mode 0
    fi
    echo "Deployment checks succeeded: https://${application_fqdn}"
    echo "Rollback point: revision=${previous_revision:-none}, backup=${backup_name}"
    exit 0
  fi

  sleep 5
done

echo "Deployment checks did not succeed within ${health_timeout_seconds} seconds: https://${application_fqdn}" >&2
false
