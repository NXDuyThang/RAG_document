#!/usr/bin/env bash
set -euo pipefail

sha=${1:-}
public_origin=${2:-}
if [[ ! "$sha" =~ ^[0-9a-f]{40}$ || ! "$public_origin" =~ ^https://[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]]; then
  echo 'Use a full Git SHA and an HTTPS origin without a trailing slash.' >&2
  exit 2
fi

root=/opt/document-rag
exec 9>"$root/deploy.lock"
flock 9

release=$(mktemp -d "$root/releases/$sha.XXXXXXXX")
tar --extract --file=- --directory="$release" --no-same-owner --no-same-permissions
(
  cd "$release"
  export NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_API_BASE_URL=/api/v1
  npm ci --include=dev
  npm run build
)

services=(document-rag-api.service document-rag-web.service)
previous=$(readlink "$root/current" || true)

activate() {
  ln -sfnT "$1" "$release/current-link"
  mv -Tf "$release/current-link" "$root/current"
}

wait_for_site() {
  for attempt in {1..20}; do
    if curl --fail --silent --max-time 5 "$public_origin/api/v1/health" |
       node -e 'const body = JSON.parse(require("node:fs").readFileSync(0, "utf8") || "null"); process.exit(body?.status === "ok" ? 0 : 1)' 2>/dev/null &&
       [[ "$(curl --silent --max-time 5 --output /dev/null --write-out '%{http_code}' "$public_origin/login")" == 200 ]]; then
      return 0
    fi
    sleep 2
  done
  return 1
}

activate "$release"
if sudo -n systemctl restart "${services[@]}" && wait_for_site; then
  printf 'Deployed %s\n' "$sha"
  exit 0
fi

echo 'Release failed startup or HTTPS health checks.' >&2
if [[ -n "$previous" ]]; then
  activate "$previous"
  sudo -n systemctl restart "${services[@]}"
  wait_for_site || { echo 'The previous release also failed health checks.' >&2; exit 1; }
  echo 'Restored the previous release.' >&2
else
  sudo -n systemctl stop "${services[@]}"
  unlink "$root/current"
fi
exit 1
