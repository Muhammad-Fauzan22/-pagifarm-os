# Catatan Keputusan Teknis & Konfirmasi Pemilik Kebun

## 1. Akses Repositori Referensi
- Repositori privat `Muhammad-Fauzan22/-pagifarm-os` (branch `pilot/dashboard-01`) mengembalikan permintaan autentikasi dan tidak dapat diakses dari lingkungan pembuatan kode ini.
- Sesuai spesifikasi Bagian 1, pengembangan dilanjutkan secara otonom pada repositori Git lokal branch `feature/pagifarm-os-v1` tanpa mengarang detail tabel di luar 9 tabel inti yang disebutkan secara eksplisit dalam spesifikasi.

## 2. Hal yang Memerlukan Konfirmasi Fisik dari Pemilik Kebun
1. **Kapasitas Lubang Tanam & Peta Fisik**: Konfirmasi label `B13–B16`, duplikasi `D5`, posisi `D8`, serta fungsi meja `B7`/`B8` (persemaian vs produksi).
2. **Parameter Agronomis Komoditas**: Angka hari panen, bobot target (mis. Bayam Hijau 80 g / 25 hr, Kangkung 100 g / 25 hr), daya hidup 92%, dan susut 5% saat ini ditandai `Belum Terverifikasi`.
3. **Saldo Awal Persediaan, Piutang & Kas**: Data piutang referensi Rp 3.084.000 dan transaksi historis Agustus 2026 **tidak** dimasukkan otomatis ke aplikasi sampai diverifikasi langsung dari dokumen sumber.
4. **Ambang Batas Monitoring**: Rentang pH, PPM, EC, dan suhu air dapat disesuaikan dari pengaturan/master setelah kalibrasi alat ukur kebun dikonfirmasi.

## ADR-002 — Model Identitas Produksi: Supabase Auth vs. Autentikasi Custom (Status: Diusulkan)

**Konteks:** Mode lokal menyimpan kredensial PBKDF2 dan sesi token 32-byte di IndexedDB (`authSessions`, pointer token di `localStorage`). Sebaliknya, migrasi PostgreSQL (`0002`, `0003`) memakai `auth.uid()` dan `public.staff_profiles`.

| Aspek | Opsi A: Supabase Auth (`staff_profiles.id = auth.users.id`) | Opsi B: Custom Auth + Edge Function |
|---|---|---|
| **RLS PostgreSQL** | Selaras langsung dengan `auth.uid()` tanpa lapisan verifikasi tambahan | Harus menerbitkan JWT custom bertanda tangan server atau memaksa semua query lewat Edge Function |
| **Reset Password & Sesi** | Dukungan bawaan Supabase (token sekali pakai, rotasi refresh token, pencabutan sesi) | Seluruh alur keamanan, rate limit, dan email reset harus dibangun dan diaudit sendiri |
| **Finance Delegated** | Dibaca RLS melalui `is_finance_delegated_manager()` di `public.staff_profiles` | Perlu sinkronisasi claim tambahan ke JWT custom |
| **Audit Log & `admin-users`** | `service_role` hanya di Edge Function `admin-users` untuk CRUD staf; klien tidak pernah melihat kunci rahasia | Sama, ditambah permukaan serangan lebih luas untuk penandatanganan token |

**Rekomendasi:** Pilih **Opsi A (Supabase Auth)** dengan sign-up publik dimatikan dan pembuatan akun staf eksklusif melalui Edge Function `admin-users` (`OWNER` only). Jangan menulis kode adapter Supabase produksi sebelum ADR ini disetujui.
