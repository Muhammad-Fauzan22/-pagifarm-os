# Foundation Batch 02 — security, browser and release readiness
Date: 20 December 2026 WIB. Cumulative base: Batch 01 a20cc67. Local candidate, not production release.

## Changes
- Production dependencies: React Router 7.18.8, Zod 4.6.7, replace ExcelJS with write-excel-file 4.1.20 (typed scalar cells, frozen header, full filter, number format, multiple sheets, lazy and synchronous ZIP path for CSP).
- Build/test: Vite 6.4.6, Vitest 4.1.12, ESLint 9 flat config, TS ESLint 8.76, explicit esbuild 0.25.12. Node 22 in Netlify config/CI; existing Node 18 no longer sufficient.
- Fail-closed hosting build: VITE_DATA_MODE=supabase explicit, public credentials only, HTTPS approved Supabase origin. Local demo remains separate.
- Cloud cache linked to auth user ID; invalidate generation on logout/account change; discard stale response and queued commands; temporary password gate; server explicitly projects staff/settings fields; bounded UTF-8 command decoding before JSON parse.
- Versioned build shell service worker: 15 assets initial, no heavy XLSX/PDF or unvisited routes in install; cache visited static modules, never API, no auto skipWaiting; error boundary for offline uncached routes.
- No change to business records, production DB, external deployment, or migration ledger.

## QA
- npm ci offline, typecheck, lint, 135/135 Vitest in 25 suites, build, edge build and syntax PASS.
- npm audit production/full each 0 known findings at checkpoint. Does not prove absolute security; ESLint 9 and Recharts 2 deprecation warnings remain; rollup reports two Zod annotation warnings, no oversized chunks.
- Chromium local synthetic demo with CSP matching netlify.toml: 30 routes x 2 viewport widths, no document overflow; monitoring save/reload, map quick save at mobile sizes; PWA visited offline and unvisited recovery; real XLSX (including finance 2 sheets), PDF, CSV ZIP inspected. No page errors in online route sweep. No actual hosted CSP headers/Netlify or physical iOS/Android tested.
- XLSX writer main chunk 63.10 kB and shared browser helper 12.65 kB combined 75.75 kB vs 938.57 kB before (uncompressed emitted JS). Openpyxl reads typed rows, 0/null and formulas not emitted; warns missing named default style. Verify native Excel before rollout; original creator metadata not retained by writer.
- Full auth/RBAC staging not executed; tests isolate identity switching with mocks, not real Supabase sessions. Production DB untouched. Offline cloud login/commands not available; local demo only. Current edge SHA in handoff. 
