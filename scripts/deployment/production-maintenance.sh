#!/usr/bin/env bash

get_production_routed_revision() {
  az containerapp revision list --name "$application_name" --resource-group "$resource_group_name" \
    --query '[?properties.active && properties.trafficWeight == `100`].name | [0]' --output tsv
}

set_production_revision_traffic() {
  az containerapp ingress traffic set --name "$application_name" --resource-group "$resource_group_name" \
    --revision-weight "$1=100" --output none
}

production_revision_host() {
  local revision_name="$1"
  local revision_host
  local deadline=$((SECONDS + health_timeout_seconds))

  while ((SECONDS < deadline)); do
    if revision_host="$(az containerapp revision show --name "$application_name" --resource-group "$resource_group_name" \
      --revision "$revision_name" --query properties.fqdn --output tsv 2>/dev/null)" &&
      [[ -n "$revision_host" ]]; then
      printf '%s\n' "$revision_host"
      return 0
    fi
    sleep 5
  done

  echo "Revision has no direct hostname: $revision_name" >&2
  return 1
}

begin_production_maintenance() {
  local running_migrations
  local application_id
  local maintenance_suffix
  local maintenance_template
  local maintenance_host

  running_migrations="$(az containerapp job execution list --name "$migration_job_name" \
    --resource-group "$resource_group_name" \
    --query 'length([?contains(`["Running", "Processing", "Pending"]`, properties.status)])' \
    --output tsv)" || return 1
  if [[ "$running_migrations" != '0' ]]; then
    echo 'A production migration job is already running. Wait for its terminal status before retrying.' >&2
    return 1
  fi

  if [[ -z "$production_maintenance_revision" ]]; then
    if [[ ! "${MAINTENANCE_IMAGE_REFERENCE:-}" =~ @sha256:[a-f0-9]{64}$ ]]; then
      echo 'Production maintenance requires the immutable staging ingress image.' >&2
      return 1
    fi

    az containerapp revision set-mode --name "$application_name" --resource-group "$resource_group_name" \
      --mode multiple --output none || return 1
    production_traffic_controlled=true
    set_production_revision_traffic "$previous_revision" || return 1

    application_id="$(az containerapp show --name "$application_name" --resource-group "$resource_group_name" \
      --query id --output tsv)" || return 1
    maintenance_suffix="${production_maintenance_suffix:-maintenance-$(date -u +%Y%m%d%H%M%S)-${RANDOM}}"
    production_maintenance_revision="${application_name}--${maintenance_suffix}"

    # The maintenance revision has its own probes and no application secrets or database connection.
    maintenance_template="$(jq -n --arg location "$azure_location" --arg suffix "$maintenance_suffix" \
      --arg image "$MAINTENANCE_IMAGE_REFERENCE" --arg previous "$previous_revision" '{location: $location, properties: {template: {
        revisionSuffix: $suffix,
        containers: [{name: "maintenance", image: $image,
          env: [
            {name: "MAINTENANCE_ENABLED", value: "1"},
            {name: "INGRESS_PORT", value: "3000"},
            {name: "ORIGIN_HOST", value: "127.0.0.1:1"},
            {name: "WKF_PREVIOUS_REVISION", value: $previous}
          ],
          resources: {cpu: 0.25, memory: "0.5Gi"},
          probes: [{type: "Readiness", httpGet: {path: "/_ingress/ready", port: 3000, scheme: "HTTP"}}]
        }],
        scale: {minReplicas: 1, maxReplicas: 1}
      }}}')" || return 1
    az rest --method patch --url "${application_id}?api-version=2024-03-01" \
      --body "$maintenance_template" --output none || return 1

    maintenance_host="$(production_revision_host "$production_maintenance_revision")" || return 1
    wait_for_ingress_response 503 "https://$maintenance_host" / || return 1
    set_production_revision_traffic "$production_maintenance_revision" || return 1
  fi

  wait_for_ingress_response 503 "$production_public_url" /
}

create_production_release_revision() (
  local release_suffix="$1"
  local api_version=2025-07-01
  local application_id
  local template_file

  application_id="$(az containerapp show --name "$application_name" --resource-group "$resource_group_name" \
    --query id --output tsv)" || return 1
  template_file="$(mktemp)" || return 1
  trap 'rm -f -- "$template_file"' EXIT

  # A revision copy can merge the latest maintenance container into the application template.
  az rest --method get --url "${application_id}/revisions/${previous_revision}?api-version=${api_version}" \
    --query properties.template --output json |
    jq -e --arg location "$azure_location" --arg suffix "$release_suffix" \
      --arg image "$target_image_reference" --arg source "$source_sha" '
        if ([.containers[] | select(.name == "application")] | length) != 1 or
          any(.containers[]; .name == "maintenance") then
          error("Expected the previous application template without a maintenance container")
        else
          .revisionSuffix = $suffix |
          (.containers[] | select(.name == "application")) |= (
            .image = $image |
            .env = ((.env // []) | map(select(.name != "DEPLOYED_SOURCE_SHA")) +
              [{name: "DEPLOYED_SOURCE_SHA", value: $source}])
          ) |
          {location: $location, properties: {template: .}}
        end' > "$template_file" || return 1

  az rest --method patch --url "${application_id}?api-version=${api_version}" \
    --body "@$template_file" --output none || return 1
)

finish_production_traffic() {
  local candidate_revision="$1"

  set_production_revision_traffic "$candidate_revision" || return 1
  wait_for_ingress_response 200 "$production_public_url" /api/health || return 1
  wait_for_ingress_response 200 "$production_public_url" / || return 1
  wait_for_ingress_response 200 "$production_public_url" /admin || return 1
  if [[ -n "$production_maintenance_revision" ]]; then
    check_deployed_listing_page "$production_public_url" || return 1
  fi
}

restore_production_traffic_after_failure() {
  if [[ "$maintenance_started" == true ]]; then
    set_production_revision_traffic "$production_maintenance_revision" &&
      wait_for_ingress_response 503 "$production_public_url" /
  else
    set_production_revision_traffic "$previous_revision" || return 1
    wait_for_ingress_response 200 "$production_public_url" /api/health || return 1
    deactivate_revisions_except "$previous_revision"
  fi
}
