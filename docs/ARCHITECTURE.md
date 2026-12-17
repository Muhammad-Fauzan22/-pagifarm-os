# Arsitektur PagiFarm OS

## Pola Lapisan (Feature-Oriented Architecture)
- **`src/types/`**: Definisi entitas TypeScript ketat.
- **`src/domain/`**: Fungsi murni deterministik (`calculations.ts`, `policies.ts`, `intelligence.ts`, `validation.ts`, `constants.ts`). Bebas ketergantungan UI dan bebas API eksternal.
- **`src/repositories/`**:
  - `local/`: Implementasi IndexedDB menggunakan Dexie (`db.ts`, `store.ts`) dengan transaksi atomik, *idempotency key*, dan audit log otomatis.
  - `supabase/`: Pemeriksa status produksi yang menolak *silent fallback* ke mode demo.
- **`src/services/`**:
  - `reporting/`: Ekspor ExcelJS dan jsPDF + AutoTable yang dimuat secara *lazy* (`dynamic import`).
  - `ai/`: Antarmuka AI opsional yang nonaktif secara default (`DisabledAiProvider`).
- **`src/app/`**: `AppContext` (state mode, peran demo, status online, notifikasi toast), `AppLayout` (shell responsif), dan `AppRouter` (lazy route-level splitting).
- **`src/features/`**: Modul halaman mandiri untuk setiap fungsi bisnis.
- **`src/components/ui/`**: Komponen UI aksesibel yang menggunakan token desain PagiFarm OS.

## Aliran Data
1. Pengguna berinteraksi dengan halaman di `src/features/*`.
2. Form divalidasi dengan skema **Zod** (`src/domain/validation.ts`).
3. Mutasi dijalankan melalui fungsi transaksional di `src/repositories/local/store.ts`.
4. `useLiveQuery` dari `dexie-react-hooks` memperbarui UI secara reaktif setiap kali IndexedDB berubah.
5. Perhitungan KPI dan grafik dilakukan secara dinamis melalui `src/domain/calculations.ts`.
