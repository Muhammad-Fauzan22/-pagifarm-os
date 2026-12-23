# PagiFarm — Addendum alignment website, CMS, monitoring & Gemini Productivity
**19 Des 2026 WIB | internal | status: spesifikasi & audit awal, bukan implementasi/deployment**

Addendum terhadap Master Plan dan checkpoint 19 Des. Permintaan terbaru mengubah urutan pekerjaan menjadi website-first untuk konten publik. Website Manager OS dirancang sekarang supaya kontraknya kompatibel, diimplementasikan setelah frontend publik siap. Penambahan monitoring wajib masuk backlog OS. Tidak mengubah source produksi, data existing, atau deploy pada tahap ini.

## 1. Baseline & merge strategy
- ZIP **PagiFarm_OS_V4_Productivity_Complete (1).zip**: 185 entries, CRC pass, telah diekstrak ke working copy terpisah. server/api.mjs lulus node --check (syntax saja). Tidak mengulang full build, typecheck, unit/browser QA paket baru saat ini.
- Compare against primary **PagiFarm_OS_01_Source_dan_Handover.zip / 01_source_code/pagifarm-os** (Module History, Edge 7 file hash verified live pada batch planning). Modul src/domain/moduleHistory.ts, src/features/reporting/ModuleHistoryPanel.tsx, supabase/migrations/0007_module_history.sql dan tests/moduleHistory.test.ts tidak ada di paket Gemini Productivity. Backend index.js bundle Gemini berbeda (SHA256 3056a26f9d380e4f50703ce56f60ba5a6c609ed1ac0e50aeb0586c4a97fabfe3 versus baseline ce30b5200b08fb7f3f12464b4c5297caa4f539258ed3fadec20792bffbbe5c51). Paket Gemini bukan drop-in replacement.
- Pertahankan handover sebagai basis; cherry-pick source UI/domain dan uji satu batch per fitur. Jangan deploy Edge baru atau re-run preseed SQL historis. Current raw archive 9/79/9.974, runtime version 50, 925 monitoring, 81 cash berdasarkan read-only sesi planning.
- Review riwayat Gemini termasuk klaim build dan error runtime hook #310: wajib lint rules-of-hooks, transition loading→ready, QA login/data real, bukan hanya tsc. Semua klaim historis belum verifikasi ulang.

### 1.1 Risiko data nyata (blocking sebelum merge/backend production)
| ID | Lokasi pada paket Gemini | Masalah & remediation |
|---|---|---|
| G-01 | server/api.mjs:53, 58–77, 205–233; src/lib/cloudExtensions.ts | settings terlihat semua user; extensions berisi financeSalaries, financeFixedCosts, financeRab, produk, custom table. Filter snapshot tidak meredaksi subkey ini. Risiko staf tak berizin dapat menerima data sensitif bila versi ini digunakan. Simpan key per scope atau redact on server berdasarkan authorization; jangan cache data finance unauthorized. Uji data response role. |
| G-02 | src/features/settings/ExtensionPreseedImporter.tsx:72–113 | mode cloud mengambil existing dari localStorage, mengirim keseluruhan merged extension ke server; localStorage stale/kosong bisa overwrite record server. incoming duplicate id juga perlu dedup internal & conflict. Jangan menjalankan importer produksi. Gunakan server-side atomic merge/diff versioned, source SHA+row/business key, validate schema/unit, approval/dry-run, preserve real records. |
| G-03 | src/features/reporting/ModuleHistoryPanel.tsx (missing), moduleHistory.ts (missing), migration 0007 (missing) | penggantian paket menghilangkan UI dan support module-history dari baseline; jangan overwrite source/Edge. |
| G-04 | server/api.mjs:205–233 dan request cap ~40k di handle | simpan extension arbitrary JSON, size caps tidak konsisten, label "tanpa menimpa" bukan jaminan. Terapkan schema per-command dan scope, granular patch, stable IDs, transactional checks. |
| G-05 | SQL_PG_CRON_REMINDERS_TEMPLATE.sql tidak ditemukan dalam ZIP | riwayat menyebut template/push, tetapi artifact/dispatcher/VAPID tidak tersedia di paket ini; jangan mengklaim delivery berjalan. Tidak menggunakan Resend. Buat jadwal/hak akses/opt-in dan verify push secara terpisah. |

### 1.2 Produktivitas yang diambil secara terpilih
- Source komponen ditemukan/terpasang: CommandPalette global Ctrl/Cmd+K; GlobalTableContextMenu; QuickCalculator di AppLayout; TaskKanbanBoard; MiniRichTextToolbar di pengumuman dan panduan; TrainingCustomSheet, ExtensionPreseedImporter, AnnouncementAuthorityPanel, cloudExtensions. VoiceInputButton file ada, integrasi end-to-end belum ditemukan pada feature page.
- Prioritas merge UI setelah baseline aman: command palette & quick calc, clipboard/context menu dengan action role per record, mobile task list/Kanban, rich text Markdown aman, guide & announcement alignment. Native ledger correction via reversal, hindari DOM-sort yang mengacaukan React controlled rows/IDs.
- Backlog: saved views, density, autosave draft per-user scoped, undo yang hanya mendukung aksi reversible (approved transaction = reversal bukan delete), paste TSV dengan preview/validasi, QR scan fallback untuk Safari, voice opt-in capability & permission, attachment compression dengan file asli bila dibutuhkan, recurring SOP checklist, struk/label print. Tidak otomatis menambah dependency atau layanan berbayar.
- Ingat kalender berada di dashboard (bukan menu tersendiri wajib), agenda input langsung, reminder fleksibel per user/event (preset H-7/H-1/H-12 jam yang bisa diedit). Role/authorization server, Owner panduan/master, no Resend, polling bukan push claim. Web push terpisah setelah permission & delivery test; no third-party notification without approval.

## 2. Website-first: arsitektur pengelolaan media
Staff (OS Website Manager) → draft/preview & approval → Supabase CMS → public projection/cache → React/Vite website. Data privat OS (runtime, customer, employee, kas, stok, monitoring) tidak masuk public projection. Public site remains statically hosted on Netlify, consumes public read-model; not an admin endpoint. No private credentials in VITE_*; publishable key where appropriate.

Actual website source **pagifarm-living-experience (5).zip**:
- src/components/interactive/SocialVideoGallery.tsx, src/lib/contentService.ts, src/lib/videoEmbed.ts, src/types/content.ts, src/data/videos.ts sudah ada. SocialVideoGallery currently mounted on HomePage:341; pageKey type covers homepage/farm/programs/guides but not proof placements live everywhere.
- All 5 core CMS tables now have draft SQL in three migration files: 20261219_content_cms.sql; 20261220_cms_core_ecosystem.sql; 20261220_content_posts_refinement.sql. This corrects detail of earlier architectural blueprint (which only describes initial 2-table migration). Database catalog in planning had none of five tables. SQL in ZIP is not proof production applied.
- Four local MP4s and three video thumbnail jpgs exist in public, but approval/content rights and person testimony still need verified before publication. No invented media claims. The already-present local tour can act as fallback only if approved and not withdrawn.

### 2.1 Content Manager specification (future OS page)
A single Website Manager section with list/filter/search, Author/publisher roles, edit draft, preview desktop/mobile, schedule, approve/reject/publish/unpublish/archived. Fields:
| Group | Fields |
|---|---|
| Media identity | content id/slug, title, source platform (TikTok, Instagram, YouTube, local direct MP4, photo), canonical source URL, normalized platform ID, aspect/orientation, optional known duration |
| Editorial | caption, description, alt text, category/tags, language, CTA label + allowlisted URL, thumbnail (approved local/uploaded asset), optional accessible transcript/subtitles |
| Placement | page_key, section_key, order, featured/active, campaign/date window, content priority |
| Safety | rights_verified flag/review, embed_status pending/playable/unavailable/blocked, checked_at, fallback thumbnail/asset, consent mode, author/reviewer audit (private only) |
| Publish | draft/review/scheduled/published/archived, published revision, published_at, starts_at/ends_at; draft updates must not alter published version until explicit publish |
Editor inputs link, not arbitrary HTML/iframe markup, server normalizes canonical HTTPS URL, allowlisted hostname + path and validates ID, reject javascript/data/file URLs and unknown redirects; no scraping or unauthorized downloading. Short links may require canonical URL or safe server-side redirect resolver with host allowlist/redirect limits and SSRF protection. Optional manual thumbnail/caption when provider metadata not obtainable. Never fake title, duration, price, reviews, or stock. For social content embed official platform player only when allowed.

### 2.2 CMS contract and publication security
Retain five core tables: site_settings, site_strings, page_sections, content_posts, content_placements. Website strings/settings/preset sections can be remotely rendered, preserving design and validated config schemas. Product/program public projection from actual OS data (no duplication of private ledger). For draft/live separation, protect base tables from anon direct reads, including draft_* columns in published rows; public read-model should expose only approved columns and active/published visibility window. Use scoped server-side role/permission (content.view/edit/review/publish/manage) based on actual OS auth source, not arbitrary app_metadata role mismatch. Don't grant all ordinary authenticated users write access. Check explicit column grants/RLS and security-invoker dependencies; choose private authoring tables with public published projection or tightly scoped server endpoint/column grants. No broad SELECT * to public. Publish entire relevant revision atomically, stable ID/version/dates and cache invalidation. Preview is authenticated; not shareable public drafts.

### 2.3 UX: media discovery, playback, consent
- Homepage: 1 featured media + horizontal compact thumbnail cards with CSS scroll snap, buttons and swipe. Avoid auto-loading all embeds. Desktop ~3 visible cards, mobile 1–2 cards. Full media page later (filter, search, paginated/lazy batches). Curated count per section and configurable order; full library archive accessible as needed.
- Default auto-scroll should only gently advance while section in viewport, visible document tab, and no touch/hover/focus/player open; stop after interaction until explicit resume or safe idle; Pause control, respect prefers-reduced-motion. Choose scroll steps and avoid continuous movement while reading captions. If only 1/0 item, no carousel auto-scroll.
- Preview native MP4 autoplay muted/playsInline only when visible (one at a time), pause when offscreen/tab hidden, no preload all clips; handle play() rejection, user controls. External previews static by default until provider consent. TikTok/YouTube official player supports control depending provider/browser; Instagram click-to-play embedded public content if allowed, no guaranteed autoplay.
- Card click opens internal accessible modal (focus trap, Escape, click outside, restore focus, scroll lock, responsive and orientation/safe area). Before loading external iframe, display provider disclosure and affirmative "Tonton di website" action, remember optional session-consent per provider (user controls and revoke), not auto load tracker. Native local player can be opened directly by click.
- "Buka di TikTok/Instagram" own UI action separate and confirmation, no automatic nav. Provider-controlled iframe may show its own links/controls; cross-origin restrictions mean cannot promise to intercept every third-party action. Test sandbox/navigation/permissions, do not overlay or remove required attribution/controls, respect platform constraints. If absolute no possibility of platform navigation or branded player, use rights-cleared local/hosted media instead.
- Embed unavailable/private/deleted or user declines: thumbnail + concise reason and optional external link after confirmation; never auto redirect. If a public post changes, recheck when feasible; don't promise external view counts. Measure first-party card impressions, consent, play click and provider play event where supported, without fake view metrics; not equivalent to native platform views.
- Cache: distinguish SUCCESS_EMPTY from NETWORK_FAILURE. Valid empty result = hide/empty state, NEVER resurrect fallback posts removed by Owner. On network error optional approved last-published, version/TTL controlled and no known revoked/timed-out content; otherwise skeleton/static brand placeholder without marketing claim. No fake products/testimony. No DB writes or paid video hosting required for link-only design. Quota considered for storing MP4; use only select rights-cleared previews.

### 2.4 Specific website issues for implementation
| ID | Exact current source | Required patch direction |
|---|---|---|
| W-01 | src/components/interactive/SocialVideoGallery.tsx:30, 68–96 | autoScroll false/horizontal continuous loop no IntersectionObserver or document visibility gate; configure active viewport, pause controls, reduced motion, touch/focus, cleanup; prevent reset jump. |
| W-02 | SocialVideoGallery.tsx:192, 265, 291, 313 | click loads iframe immediately; external anchors open directly. Add consent stage, separate dialog confirm for external links; provider error/rejection fallback; keyboard/escape tests. |
| W-03 | src/lib/contentService.ts:69,97–100 | content_posts(*) excess fields, valid empty restores static fallback. Explicit public projection+runtime parse, page_key+section, page limit/cursor, media_type and publication windows, success-empty authoritative. |
| W-04 | src/lib/videoEmbed.ts:20,25,50–69,78 | URL resolver not explicitly restricted to HTTPS/local allowlist, legacy TikTok embed/v2 path, direct MP4 before scheme validation, arbitrary external fallback. Replace with canonical typed resolver and official player/v1 where supported, reject unknown/unsafe scheme; short-link strategy and embed capability tests. |
| W-05 | supabase/migrations/20261219_content_cms.sql (initial permissive authenticated write); 20261220_cms_core_ecosystem.sql:16,28–69,107–156; refinement policy | review all migrations before DB apply. Existing role helper uses app_metadata lower-case labels not confirmed OS role. Public base table row policy + draft_* risk if table-level grants available; RLS alone does not hide columns. Implement proper read/write separation and test anon/auth/editor/publisher. |
| W-06 | HomePage.tsx:341 and types/content.ts | gallery only mounted on home at inspected source; add intended placements and dynamic categories/section settings; pagination dedicated page. |
Acceptance: local MP4 play/pause; TikTok/YouTube official embed real public link tested, Instagram allowed embed tested, invalid link rejection, no provider network before consent, no automatic nav, click-out/Esc/scroll lock, offscreen pause, hidden tab, reduced-motion, touch/swipe, success-empty no fallback, no draft data observable from anon, edit/publish atomic, no key exposure. Test desktop+mobile and network error/expired/blocked cases. Current plan is not implemented or end-to-end verified yet.

### 2.5 Provider verification references (19 Dec 2026)
- TikTok official player: https://developers.tiktok.com/docs/en/embed-player ; supports player iframe, options and postMessage controls.
- TikTok oEmbed: https://developers.tiktok.com/docs/en/embed-videos ; metadata and embed code available for eligible URL.
- YouTube official iframe parameters: https://developers.google.com/youtube/player_parameters/ ; official iframe API: https://developers.google.com/youtube/iframe_api_reference .
- Instagram public eligible embedding and author permission: https://wordpress.com/support/instagram/ (secondary reference; verify specific content in browser before claiming playability).
- Browser autoplay policy: https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay ; audible autoplay may be blocked, muted native media generally exempt; handle browser/provider differences.

## 3. Monitoring Kebun — mandatory data contract update
User required: pH sebelum, PPM sebelum, penambahan nutrisi (mL), penambahan pH up/down (mL) optional, pH sesudah, PPM sesudah. Keep date, area, optional shift/catatan/pompa per existing SOP, automatic submitted timestamp WIB, evidence attachment where permitted. No dosing recommendations by default; system records measured actions and actual measurements.

### 3.1 Data fields
- phBefore / ppmBefore (nullable measured); nutrientAddedMl (nullable measured total); optional nutrient components A/B per actual if documented, do not infer ratio.
- phUpAddedMl / phDownAddedMl nullable nonnegative, distinct direction; UI can show "Tambah pH Up/Down (opsional)" selector and measured mL, allow separate rows if both actual; explicit direction. Never subtract to hide two additions.
- phAfter / ppmAfter nullable measured. No automatic copied measurement; if no correction and no remeasurement, null and display "Belum diukur". Explicit zero is meaningful as "tidak menambahkan"; blank = not recorded.
- Legacy ph/ppm retained for backward compatibility. HistoricalSource.abMixMl/phAfter/ppmAfter preserve provenance; map existing historical old pH/PPM to before only where documented source confirms, otherwise stage "measurement stage not recorded". Do not rewrite all existing 925 or relabel actual ambiguous readings. Adapt reader, not duplicate measurement records. Upgrade validator and versioned serialization; server allows new optional fields and preserves old keys. No reimport.
- Range validation: pH finite, 0–14 (instrument/reference range caveat); PPM >=0 finite and validated instrument configured range/flag outlier; mL finite nonnegative; null accepted, draft/complete marker based on required measurement not coercing empty to zero. Preserve decimal precision; no calculated/estimated after values presented as measured.
- New monitoring form main & peta quick form share typed component/schema; same storage path. Existing hooks, RBAC and versioned API remain. UI mobile grouped BEFORE → ACTION → AFTER; status draft / recorded / incomplete with actual source. Add audit and correction flow (who/when/reason, before/after), attachment references scoped.

### 3.2 Code touchpoint
| Layer | Existing source |
|---|---|
| Domain and type | src/types/entities.ts:289 MonitoringLog; src/domain/validation.ts:50 monitoringLogSchema; src/domain/monitoringHistory.ts |
| Input | src/features/monitoring/MonitoringPage.tsx:31–96; src/features/farm-map/FarmMapPage.tsx:320 quick submit |
| Local/cloud | src/repositories/local/engine.ts:844, src/repositories/local/store.ts:14; server/api.mjs:130 createMonitoringLogTx |
| Reporting | src/features/reporting/ReportingPage.tsx:76, src/features/dashboard/DashboardAnalytics.tsx:16; export and import mapping, history table and tests |
| Historical | historicalSource snapshot remains immutable; source workbook original, 924 historical imported + 1 prior row, do not rerun existing staging/publish. |
UI summary show values before → after, deltas only when both measured, actual addition volume, trends separately grouped by before/after and area/time; do not averaging before and after as same metric. Export headers explicit units, date filter same, provenance and blanks preserved. Inventory impact only if nutrient composition/unit conversion and stock posting authorization proven; no automatic consumption from historical numeric amount.

### 3.3 Acceptance tests
New monitoring logs with zero, null, decimal, pH range invalid, PPM negative, nutrient negative, pH up vs down, no correction/no after, changed after without addition, no timestamp manual, quick form identical, local/cloud roundtrip, concurrent updates, raw 925 preservation, historical log unaffected, dashboard/report correct series, export and import roundtrip, unauthorized edit denied. Do not publish/execute live SQL during plan.

## 4. Recommended work order
W1 — website audit baseline, repair URL resolver/public contract/visibility & empty-state, use mock **test fixtures only** offline; gallery & modal UX/consent; real eligible links provided by Owner for manual QA.
W2 — public CMS resolver and secure draft/published contract, local test schema and RLS, no production write. Preserve public website style/render fallback. Use existing five migrations as reviewable drafts; do not blindly run.
W3 — test media and responsive, performance, preview locally; Netlify target needs reconnection (from prior baseline).
OS1 — finish source stabilization/Module History, selective merge of Gemini safe UI, review privacy and merge semantics. Monitoring required fields as first targeted OS domain batch. No overwrite production settings/records.
OS2 — future Website Manager UI/review/permissions, same data contract and public projection; release only after authorization, live readback and role QA.
OS3 — reviewed native Excel migrations and productivity roadmap from Master Plan. No extra paid services, no Resend, no raw/private data in website. 

**Decision/disclosure:** website-first is current user priority, OS monitoring recorded as mandatory next OS work. This addendum does not claim source patches, CMS deployment, autoplay verified, realtime external views, or full build/QA of Gemini package. Current original ZIPs and existing cloud state untouched.
