#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
out="dist-cloudflare"
if [[ -e "$out" || -L "$out" ]]; then
  echo "Build output already exists. Use a fresh checkout or remove only the generated dist-cloudflare directory." >&2
  exit 1
fi
# Publish only reviewed static application files, not private or development files.
public_files=(
  index.html
  style.css
  tables.css
  activities.css
  chat.css
  scoreboard.css
  auth.css
  auth-mode.js
  auth.js
  core.js
  data.js
  tables.js
  drive.js
  activities.js
  chat.js
  scoreboard-data-a.js
  scoreboard-data-b.js
  scoreboard.js
  announcements.js
  app.js
  assets/icons.js
  assets/mark.svg
  assets/dm-sans.woff2
  assets/bukidnon.webp
  robots.txt
  _headers
)
shopt -s nullglob nocaseglob
for notice in assets/*license* assets/*licence* assets/*notice* assets/*ofl*; do
  if [[ -f "$notice" && ! -L "$notice" ]]; then public_files+=("$notice"); fi
done
for file in "${public_files[@]}"; do
  [[ -f "$file" && ! -L "$file" ]] || { echo "Missing or unsafe public asset: $file" >&2; exit 1; }
  if [[ "$file" == *.js ]]; then node --check "$file"; fi
done
mkdir "$out"
for file in "${public_files[@]}"; do
  mkdir -p "$out/$(dirname "$file")"
  cp -- "$file" "$out/$file"
done
if [[ "${RAISE_GOOGLE_AUTH:-0}" == "1" ]]; then
  printf 'window.RAISE_GOOGLE_AUTH = true;\n' > "$out/auth-mode.js"
fi
test -s "$out/index.html"
echo "Cloudflare static output ready: $out"
