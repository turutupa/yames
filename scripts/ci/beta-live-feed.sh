#!/usr/bin/env bash
# Download the live beta feeds (latest.json, android-beta.json) of the rolling `beta` release
# into DIR, for beta.yml. No release, or a release without a feed, leaves the file out; any
# other failure (network, auth) is fatal, so the version check and the merge never run blind.
#   GH_TOKEN=... GH_REPO=owner/repo bash scripts/ci/beta-live-feed.sh DIR
set -euo pipefail
dir=${1:?DIR}
mkdir -p "$dir"
if ! gh release view beta --json assets --jq '.assets[].name' > "$dir/.assets" 2> "$dir/.err"; then
  if grep -qi 'not found' "$dir/.err"; then
    echo "No beta release yet."
    exit 0
  fi
  cat "$dir/.err" >&2
  echo "::error::could not read the beta release's assets"
  exit 1
fi
for f in latest.json android-beta.json; do
  if grep -qx "$f" "$dir/.assets"; then
    gh release download beta -p "$f" -D "$dir" --clobber
    echo "live $f: version $(node -p 'require(require("path").resolve(process.argv[1])).version' "$dir/$f" 2>/dev/null || echo '?')"
  fi
done
