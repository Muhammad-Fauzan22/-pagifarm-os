# PagiFarm OS — Batch 35 / v2.2.5
Tanggal: 21 Desember 2026 (WIB)
Commit: 0124b92.
Production: https://pagifarm-os.netlify.app
Netlify publish: 6b29096458b96a81001111c9 (current/ready; previous 6b28df5c5daeb79ccffe8fd3). Supabase pagifarm-api v18 ACTIVE, exact source readback matches candidate. No migration executed. No production data deletion or synthetic test data in production. Website unchanged.
PWA release revision 17488d736c8277145652, soft update minimum 2.1.4.

## Coverage
- Nursery, planting, harvest: existing ProductionActions audited removal and linked stock/seed guard maintained.
- Monitoring, packing: existing RemoveOperationalButton maintained.
- Inventory, crop, supplier, area: new row action archives active record; safeguards stock, open transactions, production references. Inventory mapping to CMS blocks archive until unmapped.
- Purchase: new row action cancels only untouched draft with audit; identity retained and API prevents subsequent receive/pay/reimburse/correct.
- Task: cancel open task and scheduled notifications, preserves completed history. Incident: deletes only unlinked record, snapshots old record and incident history to audit. 
- Training history: now includes delete/archive button. Existing training booking cancellation and produce reversal remain.
- Financial account: deactivate with confirmation (retain balance/records), user access deactivate with confirmation (retain account). Financial transaction and payment labels clarify reverse instead of delete.
- Sales: visible delete action on rows for managers; posted orders not deleted; invoices cancel unprocessed sale/group or redirect training booking to source. 
- Worktables: direct row archive desktop/mobile. Existing customer and calendar actions maintained.
- Read-only derived metrics, audit logs, raw workbook archives, and protected linked/posted data are not hard-deletable. No website manager/public website changes. Invoice templates intentionally deferred as requested.
 
## QA
- Typecheck: pass; lint: pass; build: pass; edge build: pass.
- 217 tests, 44 files passed, including 3 new tests on stock, permissions, stale versions, task/incident dependency, purchase state and audit.
- Netlify current deploy confirmed; Supabase function exact source readback.
- No live destructive test, logged-in browser or full per-device visual QA executed at user's earlier preference for reduced browser usage. Manual review still recommended.
- Initial Netlify upload attempt with mistyped ID returned 404; correct site verified by name and successfully deployed. No other project altered.

## Next milestone
Invoice template editor: Hydroponic Store (delivery), Outing Class & Agro-Education (booking/DP and settlement), additional types derived from two supplied DOCX. Source files remain in user attachment; do not publish them. Build structured accounting rows + editable detail blocks; custom row/column and safe merges, PDF pagination/repeating headers/long text wrapping and DOCX export. Validate sample PDFs against references and arithmetic before release.
