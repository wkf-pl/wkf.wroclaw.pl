#!/usr/bin/env bash

set -euo pipefail

ubuntu_sources_path="${1:-/etc/apt/sources.list.d/ubuntu.sources}"
ubuntu_archive='https://archive.ubuntu.com/ubuntu/'

if [[ ! -f "$ubuntu_sources_path" ]]; then
  exit 0
fi

if [[ "${2:-}" == '--probe' ]]; then
  archive_candidates=(
    "$ubuntu_archive"
    'https://mirrors.edge.kernel.org/ubuntu/'
    'https://ubuntu.osuosl.org/ubuntu/'
  )
  readarray -t suites < <(awk '/^Suites:/ { for (i = 2; i <= NF; i++) if (!seen[$i]++) print $i }' "$ubuntu_sources_path")
  ubuntu_archive=''

  for archive in "${archive_candidates[@]}"; do
    reachable=true
    for suite in "${suites[@]}"; do
      if ! curl --fail --silent --location --connect-timeout 4 --max-time 8 \
        --output /dev/null "${archive}dists/${suite}/InRelease"; then
        reachable=false
        break
      fi
    done

    if [[ "$reachable" == true ]]; then
      ubuntu_archive="$archive"
      break
    fi
  done

  if [[ -z "$ubuntu_archive" ]]; then
    printf 'No configured Ubuntu archive is reachable.\n' >&2
    exit 1
  fi
fi

printf 'Using Ubuntu archive %s\n' "$ubuntu_archive"
sed --in-place --regexp-extended \
  "s#^(URIs:[[:space:]]+)(mirror\+file:/etc/apt/apt-mirrors\.txt|https?://([[:alnum:].-]+\.)?archive\.ubuntu\.com/ubuntu/?)([[:space:]]*)\$#\1${ubuntu_archive}\4#" \
  "$ubuntu_sources_path"
