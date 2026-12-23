# PagiFarm — Batch 10: validasi staging dan perbaikan keamanan
20 Desember 2026, 14:51 WIB. **Staging SQL verified, not production-ready.**
Continued Batch09 (OS 207bac7, website 9926126), without reinitialization.
New source commits OS **ee38c25**, website **bcba379**. No Git push.
## Changes and explicit authorization
- Initially the persistent migration was held by approval review. User explicitly authorized SQL and access-control changes on staging only. After actual local PostgreSQL tests, applied two migrations on verified isolated project **zmojqmdkifpajdkwkvts**. Production project not contacted, modified or deployed; no historical workbook reset/reimport. Existing ERP synthetic rows preserved.
- Staging ledger: 20261220074600 catalog_mapping_publish_guard, 20261220074742 rls_helper_security_guard. Exact SQL in OS supabase/handoff/catalog_mapping_publish_review.sql and rls_helper_security_review.sql. Initial review-only banner on first SQL retained to preserve exact reviewed source; now applied to staging, **not production**. Backup previous CMS function definitions from stage, plus security inverse file kept in handoff; any rollback requires permission. No broad schema changes to production.
- Mapping checked both save and publish, fresh vegetable requires active gram/kg HASIL_PANEN. Publish rechecks under runtime row lock; invalid mapping after draft causes atomic failure rather than silently dropping product. Staging tests use 250 g and Rp16.500 synthetic only, never business data.
- Legacy role helpers moved to non-exposed private schema by ALTER SET SCHEMA preserving function OIDs and all 91 RLS policy dependencies; scoped auth.uid logic unchanged. Cash trigger changed to SECURITY INVOKER, direct execute revoked from public/anon/authenticated. Reviewed live dependencies (91, no other source-function references); tested role visibility and immutability.
- Restored Chromium using pinned npm runtime @sparticuz/chromium 158.0.1 (CDN failed); disposable PostgreSQL WASM @electric-sql/pglite 0.6.3. Reproducible runner under scripts/qa/isolated-postgres, separate lockfile. No application dependency changes. New browser live staging diagnostic script includes failure reporting.
## Executed QA
| Gate | Result |
|---|---|
| Local PostgreSQL actual historical schema + CMS/guard migrations | PASS; 7 rollback RPC scenarios and anonymous-public/read deny check |
| Real staging SQL CMS under service_role | PASS 7 groups: ungranted manager, missing/wrong mapping, stale revision, draft private, exact public price/weight/private-field exclusion, master changed after draft, delegated editor vs owner, unconfirmed/expired price, archive removal (grouped into seven). Explicit rollback, no persistent fixture rows. |
| Local PostgreSQL RLS & legacy cash | PASS five role scenarios and cash approved update/delete blocked, draft update allowed |
| Real staging SQL security | PASS same five role cases and trigger protections; relational staff/cash rows remain 0 after rollback |
| Policy dependency check | 91 before/after; all preserved |
| Staging snapshot & runtime after changes | revision 17, runtime v30, 0 catalog drafts, 0 relational QA users/cash; no live synthetic public products. ERP data not overwritten; rollback may leave identity sequence gaps, not transaction records. |
| Security advisor | prior 1 anon SECURITY DEFINER + 3 authenticated warnings gone; 0 public/auth-executable SECURITY DEFINER functions in public schema. 14 INFO no-policy and one WARN leaked-password protection remain. |
| Real HTTP REST public snapshot | PASS HTTP 200, rev17 and 0 products/programs/posts/placements |
| Website local unit/build | PASS 22/22 executed, 1 optional old fixture test skipped |
| Website full local Playwright | PASS 75/75, all devices, underlying browser restored |
| OS typecheck/lint/test/build/edge | PASS 162/162 Vitest, 31 suites, build checks |
| OS browser monitoring | PASS 5 viewport widths, before/after pH/PPM, export xlsx/pdf/zip, map quick save, no errors |
| OS local browser PWA | PASS 31 routes x2 widths, offline caching/recovery, finance two-sheet export, overflow none |
| Website actual native browser + staging REST | BLOCKED: two tries, request net::ERR_ABORTED (client 6-second timeout), direct HTTP curl succeeded. Cannot claim live browser CMS integration or actual owner/editor login. |
SQL tests simulate database JWT claim role evaluation and call the real functions under service_role; not an actual HTTP session login, not an Edge invocation. Stage Edge remains v2; local Batch09 candidate not deployed. Current website local demo suite plus direct REST tested, no frontend deployment. Do not claim full browser E2E for staged CMS.
## Remaining priority backlog
1. Stage-only native network/HTTP auth: provision owner/editor QA credentials through admin; no credentials in checkpoints. Deploy reviewed local Edge candidate only to staging, compare versions, then real HTTP owner/manager/delegated editor and catalog publish/website/cleanup. Stage HTTP public read succeeds; browser GET timeout requires diagnosing proxy/network CORS path. No production deployment. Stage frontends isolated Netlify staging/UAT not done.
2. Security: leaked password protection disabled; verify available tier/owner settings and enable if approved, no paid upgrade assumed. INFO intentional service-only private tables with denied grants; archive review remains. Media lifecycle/storage policy, private incident attachments and fresh dependency scans. Production schema read-only baseline review (not contacted here).
3. Continue ERP backlog with actual partial receipt/dispatch, returns and purchase payment reversal, HPP, payroll/budget, training, tasks, monitoring attachments. Existing stage sales endpoints previously verified, do not rerun one-time fixtures blindly. No invented master data/stock/prices; owner verifies actual product mapping.
4. Full dynamic CMS extensions, content/media/nav/FAQ/SEO/preview/version rollback, physics/3D calibration and optimization. No new 3D/ERP functionality claimed this batch.
5. Final staging frontend/UAT, complete production migration review, explicit production authorization prior to any release. No production changes whatsoever this batch.
