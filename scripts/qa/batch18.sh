#!/usr/bin/env bash
# Run inside a disposable checkout with locked dependencies installed in both apps
# and scripts/qa/isolated-postgres. No production credentials or network required.
set -euo pipefail
cd "$(dirname "$0")/../.."
export VITE_DATA_MODE=supabase VITE_CMS_ENABLED=true VITE_APP_ENV=production VITE_SUPABASE_URL=https://fecttvtxbvdzgwmdwrbk.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_synthetic_example
export PF_QA_PORT="${PF_QA_PORT:-4397}"
if [[ -z "${PF_CHROMIUM_EXECUTABLE:-}" ]] && command -v chromium >/dev/null; then export PF_CHROMIUM_EXECUTABLE="$(command -v chromium)"; fi
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
node_modules/.bin/esbuild scripts/qa/catalog-seed.ts --platform=node --bundle --outfile="$scratch/catalog.cjs"
node "$scratch/catalog.cjs" >"$scratch/draft.sql"
node scripts/qa/isolated-postgres/test-private.mjs .
node scripts/qa/isolated-postgres/test-price.mjs "$scratch/draft.sql"
node scripts/qa/private-image.mjs
npm run typecheck
npm run lint
npm test
npm run build
cd ../pagifarm-living-experience
npm test
npm run build
node ../pagifarm-os/scripts/qa/serve-csp.mjs & pid=$!
trap 'kill "$pid" || true; rm -rf "$scratch"' EXIT
sleep 1
node tests/flow-cms.mjs
node tests/review-catalog.mjs
