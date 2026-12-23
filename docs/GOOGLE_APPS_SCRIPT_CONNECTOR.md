# Dokumentasi Konektor Google Apps Script / Webhook — PagiFarm OS V3

*(Bukan prioritas implementasi kode saat ini — disimpan sebagai acuan arsitektur integrasi dua arah Google Sheets ↔ PagiFarm OS.)*

## Tujuan
Menghubungkan Google Sheets operasional dengan backend **PagiFarm OS** (`server/api.mjs` / Supabase Edge Function) tanpa input ganda.

## Dua Arah Aliran Data
1. **Google Sheets → PagiFarm OS (Input Cepat)**
   - Trigger `onEdit` atau *time-driven trigger* di Apps Script membaca baris baru.
   - Mengirim `POST` JSON ke URL Webhook backend dengan header `X-PagiFarm-Token: <secret>`.
   - Payload wajib menyertakan `external_id` (mis. hash sheet + nomor baris + tanggal) sebagai *idempotency key* agar baris yang dikirim ulang tidak pernah tercatat dua kali.
2. **PagiFarm OS → Google Sheets (Rekap & Arsip)**
   - Setelah perubahan tersimpan di `public.pf_runtime_state`, backend memicu `POST` ke Web App URL Apps Script untuk memperbarui tab arsip.

## Prinsip Keamanan
- Simpan token rahasia di **PropertiesService** Apps Script dan *Environment Secrets* server/Supabase — **jangan** pernah ditulis di frontend (`VITE_*`).
- Selalu gunakan sanitasi prefiks `'` untuk nilai teks yang diawali `=`, `+`, `-`, `@` agar bebas *formula injection*.
