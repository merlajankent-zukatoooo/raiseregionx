#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
out="dist-cloudflare"
if [[ -e "$out" ]]; then
  echo "Build output already exists. Use a fresh checkout or remove only the generated dist-cloudflare directory." >&2
  exit 1
fi
mkdir "$out"
# Same static-site boundary as the existing GitHub Pages workflow.
# Do not publish repository metadata, spreadsheets, tests or Apps Script services.
cp -R index.html ./*.css ./*.js assets "$out/"
cp deploy/robots.txt "$out/robots.txt"
cp deploy/cloudflare-headers "$out/_headers"
test -s "$out/index.html"
echo "Cloudflare static output ready: $out"
