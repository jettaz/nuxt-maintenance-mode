#!/usr/bin/env bash
# Builds test/smoke/app with the packed module, runs it on Node and checks it from the outside.
set -euo pipefail

dir="$(cd "$(dirname "$0")" && pwd)"
port=4517
pin=839201

bash "$dir/build.sh" node-server

PORT=$port NUXT_MAINTENANCE_MODE_PIN=$pin node "$dir/app/.output/server/index.mjs" &
server=$!
trap 'kill $server' EXIT

for _ in $(seq 1 50); do
  curl -s -o /dev/null "http://localhost:$port/api/_maintenance/status" && break
  sleep 0.2
done

node "$dir/check.mjs" "http://localhost:$port" "$pin"
