#!/usr/bin/env bash
# App-first verification. Always local. Never deploys or accesses Supabase.
set -euo pipefail
cd "$(dirname "$0")/../.."
export VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= VITE_SUPABASE_PUBLISHABLE_KEY=
export VITE_DATA_MODE=demo
for task in typecheck lint test build build:edge; do npm run "$task"; done
node scripts/qa/commerce-edge-isolated.mjs
if [[ "${PF_RUN_BROWSER:-0}" == 1 ]]; then
  export PF_QA_PORT="${PF_QA_PORT:-4198}"
  node scripts/qa/serve-csp.mjs & server_pid=$!
  trap 'kill "$server_pid" 2>/dev/null || true' EXIT
  for i in {1..40}; do curl -fsS "http://127.0.0.1:${PF_QA_PORT}/" >/dev/null 2>&1 && break; sleep .25; done
  curl -fsS "http://127.0.0.1:${PF_QA_PORT}/" >/dev/null
  for test in commerce-partial-smoke monitoring-smoke pwa-routes-smoke; do node "scripts/qa/${test}.mjs"; done
fi
