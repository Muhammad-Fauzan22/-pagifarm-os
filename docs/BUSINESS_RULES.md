# Aturan Bisnis & Rumus Deterministik

Seluruh rumus diimplementasikan dalam fungsi TypeScript murni di `src/domain/calculations.ts` dan diuji di `tests/unit/calculations.test.ts`.

## 1. Persemaian
- **Daya Kecambah (%)** = `(Bibit Berhasil / Benih Disemai) × 100` (mengembalikan `null` bila pembagi ≤ 0).
- **Sisa Bibit** = `Bibit Berhasil − Bibit Dipindah Tanam − Bibit Ditolak`.

## 2. Kapasitas & Utilisasi Area
- **Utilisasi (%)** = `(Lubang Terisi / Kapasitas Terverifikasi) × 100`.
- Area berstatus `unverified` atau tanpa kapasitas (`null`) **tidak dihitung** dalam total kapasitas operasional terverifikasi.

## 3. Estimasi Panen (Tanpa AI)
- **Tanggal Estimasi Panen** = `Tanggal Acuan (Semai atau Pindah Tanam) + Durasi Panen (hari kalender)`.
- **Populasi Produktif** = `Populasi Pindah Tanam × (Daya Hidup % / 100)`.
- **Estimasi Bruto (g)** = `Populasi Produktif × Target Bobot per Tanaman (g)`.
- **Estimasi Neto (g)** = `Estimasi Bruto × (1 − Susut Panen % / 100)`.

**Contoh Verifikasi Wajib:**  
1.000 tanaman × 92% = 920 tanaman produktif → 920 × 100 g = **92,0 kg bruto** → 92,0 kg × 95% = **87,4 kg neto**.

Parameter yang hilang menghasilkan status `forecastComplete = false` tanpa mengisi angka buatan. Nilai `0` dibedakan tegas dari data kosong (`null`).

## 4. Realisasi Panen & Neraca Massa
- **Validasi Wajib**: `Berat Bruto (g) = Berat Layak Jual (g) + Berat Reject (g) + Berat Susut (g)`.
- **Pencapaian Panen (%)** = `(Total Layak Jual / Estimasi Neto Awal) × 100`.
- **Persentase Reject (%)** = `(Berat Reject / Berat Bruto) × 100`.

## 5. Persediaan
- **Saldo Stok** = `Saldo Awal + Total Masuk − Total Keluar`.
- Pergerakan stok yang menyebabkan saldo negatif ditolak.

## 6. Piutang & Arus Kas
- **Sisa Piutang** = `Nilai Tagihan − Pembayaran Sah − Kredit Disetujui` (integer IDR).
- **Saldo Kas Akhir** = `Saldo Awal + Kas Masuk − Kas Keluar + Transfer Internal Bersih (akun terpilih)`.
- Pada laporan **konsolidasi**, transfer internal saling meniadakan (= Rp 0).
- Setoran modal dan penarikan pemilik dipisahkan dari pendapatan/biaya operasional.
- Transaksi `DISETUJUI` tidak boleh dihapus permanen; pembatalan dilakukan dengan jurnal pembalikan (*reversal*).
