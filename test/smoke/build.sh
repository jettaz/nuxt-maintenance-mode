#!/usr/bin/env bash
# Packs the module as npm would publish it, installs it into test/smoke/app and builds that app.
# Usage: test/smoke/build.sh [preset]   (node-server, vercel, netlify or cloudflare_module; default node-server)
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
app="$root/test/smoke/app"

cd "$root"
tarball="$(npm pack --silent --pack-destination "$app" | tail -1)"
mv "$app/$tarball" "$app/package.tgz"

cd "$app"
# A fresh copy every time: npm keeps an installed file: tarball even when its contents changed.
rm -rf node_modules/@jettaz package-lock.json
npm install --no-audit --no-fund --silent
NITRO_PRESET="${1:-node-server}" npx nuxi build
