# Batch 10 — staged CMS mapping and security remediation
Date 20 Dec 2026 WIB. Explicit staging-only permission obtained after initial migration approval hold.
Staging ref zmojqmdkifpajdkwkvts; production not contacted or modified.
Actual staging migration ledger:
- 20261220074600 catalog_mapping_publish_guard: exact SQL source `supabase/handoff/catalog_mapping_publish_review.sql` (its initial review banner is preserved as historical source).
- 20261220074742 rls_helper_security_guard: exact SQL source `supabase/handoff/rls_helper_security_review.sql`.
Pre-change rollback files `catalog_mapping_rollback_staging.sql` and `rls_helper_security_rollback_staging.sql` require separate rollback authorization.
No change to prior migration files. Do not use stage-only migrations in production without baseline and approval.
Local PGlite actual migration assembly + 7 SQL CMS cases and 5 RLS role cases, cash trigger checks pass;
then same rollback scripts pass on real stage under SQL roles. Tests model auth roles via SQL claims, not real HTTP auth sessions. All synthetic rows rolled back; audit/history sequence gaps may occur.
Current counts: publication revision 17; runtime v30; zero drafts; zero relational legacy fixture rows.
91 policy dependency OIDs preserved. Public/authenticated executable security-definer finding count 0.
14 INFO no-policy findings, one WARN leaked-password protection remains.
Stage Edge still v2; local candidate from Batch09 not deployed. No actual Netlify deploy. 
