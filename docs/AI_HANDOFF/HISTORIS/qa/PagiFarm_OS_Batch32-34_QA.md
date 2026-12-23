# PagiFarm OS — Checkpoint Batch 32–34 / v2.2.4
Tanggal: 21 Desember 2026 WIB
- Base: b044f01; commit rilis: 159be07fbc873086f81b4d31923dfa707772b7ef.
- URL: https://pagifarm-os.netlify.app
- Netlify production deploy: 6b28df5c5daeb79ccffe8fd3, READY, current; published 21 Desember 2026 15:12:49 WIB.
- Supabase project existing PagiFarm OS: pagifarm-api v17 ACTIVE, retrieval source byte-for-byte identical to locally bundled and uploaded code.
- Runtime state query read-only: one row, version 83. No SQL migration, account modifications, synthetic production transactions, reimport, or website changes.
- Edge SHA256 a6e065c78a764b5d6b19fbdd02377da98c64f04ea8f340edd541bac7ad970b9e; PWA revision 503297252be6424b0faf; minimum supported client 2.1.4 unchanged (soft update).
## Implemented
32: Actual cash-received training vegetable sales, 250 g/pack, machine-validated positive integer price/pack count, active planting selection, linked operational allocation and separate sale record. Original estimate preserved; remaining estimate clamps to zero and subtracts actual net harvest plus direct training sales. New sale requires configured payment account and both training/finance manage permissions. Idempotent create, stale-version check, atomic reversal/new correction, explicit cash reversal routing, audit. Do not record the same direct sales as warehouse harvest. Date/customer of training with linked sales and deletion of linked cycle are protected.
33: Monitoring analytics per bed/period or inferred cycle (only unique verifiable candidate). Measured before/after pH/PPM plotted separately; change between inspections only with distinct real timestamps in the same cycle; missing volumes distinct from zero; possible rain/dilution/uptake/evaporation factors are hypotheses, not verified causes. Export PDF landscape, XLSX, CSV detailed records. Prior daily aggregate chart replaced.
34: Right-side actions monitoring, packing, purchases; audited delete of non-historical monitoring and last packing batch; permission and revision checks. Finance linked training sales must be reversed from source. Existing actions retained elsewhere. Forecast reports and views updated, original target preserved in comparison chart.
## QA
Typecheck PASS; lint PASS; edge bundle PASS; Vite/PWA build PASS (Rollup benign Zod annotation warnings). Vitest 43/43 files, 214/214 tests including four new isolated regression cases for idempotency, linked ledgers/remaining estimate, atomic correction/reversal, invalid permissions/missing account, monitoring missing/zero and ambiguity/rate, audit-preserving removal. Backend code readback exact; Netlify deployment current ready. Logs included.
## Limits and next steps
- User requested reduced browser usage and review themselves. No authenticated live browser smoke test or transaction write in production. Owner/Manager/Operator end-to-end live UI and two installed device soft-update behavior remain unverified.
- Not every table has uniform double-click cell editing and deletion; current scope right-side and safe audited actions on edited modules. Financial/linked data cannot be hard-deleted; protected workflows require reconciliation. Continue universal table accessibility, mobile, and safe correction coverage in next iteration.
- Cycle attribution is intentionally conservative; unknown historical cycle end or overlapping cycles cannot reliably link. Close dates must be captured explicitly; direct training sale actual plants removed not inferred from grams. Confirm real sale and avoid duplicate harvest posting.
- Training sale payment mapping must be set in current financial settings. Manager without finance permission cannot post cash. Corrections are documented reversals; not silent overwrites.
- Existing public website is held per instruction. No additional website asset changes or training public agenda publication.
- First next step: existing owner login verify v2.2.4; review Pelatihan & Bisdev direct sale (no test entry in production; use actual legitimate sale), Monitoring filter/export, action buttons. Confirm PWA update on current installed devices.
