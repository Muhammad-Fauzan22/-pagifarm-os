#!/usr/bin/env bash
# Build three genuine isolated PWA releases. Temporary version changes are restored.
# Run only after normal build passes; do not run alongside another build.
set -euo pipefail
cd "$(dirname "$0")/../.."
export VITE_DATA_MODE=demo VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY=
out="${1:?Provide disposable absolute output directory}"
[[ "$out" = /* && ! -e "$out" ]] || { echo 'Use a fresh absolute directory'; exit 2; }
mkdir -p "$out"
cp package.json release-policy.json "$out/"
cp -a dist "$out/a"
restore(){ cp "$out/package.json" "$out/release-policy.json" .; rm -rf dist; cp -a "$out/a" dist; }
trap restore EXIT
for release in b c; do
  node --input-type=module - "$release" <<'JS'
import fs from 'node:fs';
const hard=process.argv[2]==='c';
const p=JSON.parse(fs.readFileSync('package.json','utf8'));
p.version=hard?'2.1.6':'2.1.5';
fs.writeFileSync('package.json',JSON.stringify(p,null,2)+'\n');
fs.writeFileSync('release-policy.json',JSON.stringify({version:p.version,minimumVersion:hard?p.version:'2.0.1',notes:[hard?'QA saja: pembaruan wajib':'QA saja: pembaruan opsional']},null,2)+'\n');
JS
  npx --no-install vite build
  node scripts/precache.mjs
  cp -a dist "$out/$release"
done
