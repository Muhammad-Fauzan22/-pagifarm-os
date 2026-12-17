import React, { useState } from 'react';
import { Upload, FileSpreadsheet } from 'lucide-react';
import { parseIndonesianDate, parseIndonesianNumber } from '@/utils/format';
import { buildCsv, downloadBlob } from '@/utils/csv';
import { Badge, Button, Card, ErrorBanner, PageHeader, Select } from '@/components/ui';
import { useApp } from '@/app/providers/AppContext';

interface PreviewRow {
  rowNum: number;
  raw: string[];
  valid: boolean;
  message: string;
}

const TEMPLATES: Record<string, { label: string; headers: string[]; sample: string[] }> = {
  growing_areas: {
    label: 'Area Tanam',
    headers: ['kode', 'nama', 'zona', 'tipe', 'kapasitas'],
    sample: ['G1', 'Meja G1', 'A', 'NFT', '300'],
  },
  cash_transactions: {
    label: 'Transaksi Kas',
    headers: ['tanggal', 'jenis', 'kategori', 'deskripsi', 'nominal'],
    sample: ['17/12/2026', 'PENGELUARAN', 'Nutrisi', 'Beli AB Mix', '150.000'],
  },
  customers: {
    label: 'Pelanggan',
    headers: ['nama', 'kategori', 'kontak', 'telepon', 'termin_hari'],
    sample: ['Restoran Contoh', 'RESTORAN', 'Bapak A', '0812000000', '14'],
  },
};

export const ImportPage: React.FC = () => {
  const { notify } = useApp();
  const [importType, setImportType] = useState('cash_transactions');
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [error, setError] = useState('');

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    setRows([]);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Pratinjau cepat saat ini menerima berkas .csv (UTF-8). Untuk .xlsx, simpan sebagai CSV atau gunakan modul impor lanjutan.');
      return;
    }
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      setError('Berkas CSV kosong atau tidak memiliki baris data.');
      return;
    }
    const hdr = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
    setHeaders(hdr);
    const preview: PreviewRow[] = lines.slice(1, 51).map((line, i) => {
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      let valid = true;
      let message = 'Siap diimpor';
      if (importType === 'cash_transactions') {
        const dt = parseIndonesianDate(cols[0] ?? '');
        const amt = parseIndonesianNumber(cols[4] ?? '');
        if (!dt) { valid = false; message = 'Tanggal tidak valid (gunakan DD/MM/YYYY atau YYYY-MM-DD)'; }
        else if (amt === null || amt <= 0) { valid = false; message = 'Nominal tidak valid'; }
      } else if (importType === 'growing_areas') {
        if (!cols[0]) { valid = false; message = 'Kode area wajib diisi'; }
      } else if (importType === 'customers') {
        if (!cols[0]) { valid = false; message = 'Nama pelanggan wajib diisi'; }
      }
      return { rowNum: i + 2, raw: cols, valid, message };
    });
    setRows(preview);
    notify(`${preview.length} baris berhasil dibaca ke area staging pratinjau.`);
  };

  const downloadTemplate = () => {
    const tpl = TEMPLATES[importType];
    const csv = buildCsv(tpl.headers, [tpl.sample]);
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `template-${importType}.csv`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Persiapan Impor Data (CSV / Excel)"
        subtitle="Seluruh data melewati tahap pratinjau, normalisasi tanggal/angka Indonesia, dan validasi sebelum dimasukkan ke database."
        actions={
          <Button variant="outline" onClick={downloadTemplate}>
            <FileSpreadsheet className="w-4 h-4" /> Unduh Template CSV
          </Button>
        }
      />

      <Card className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <Select
            label="Jenis Data Impor"
            value={importType}
            onChange={(e) => { setImportType(e.target.value); setRows([]); }}
            options={Object.entries(TEMPLATES).map(([k, v]) => ({ value: k, label: v.label }))}
          />
          <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-input border border-dashed border-forest bg-forest-surface/50 text-forest text-sm font-medium cursor-pointer hover:bg-forest-surface min-h-[42px]">
            <Upload className="w-4 h-4" />
            <span>Pilih Berkas CSV</span>
            <input type="file" accept=".csv" className="hidden" onChange={handleFile} />
          </label>
        </div>
        {error && <ErrorBanner message={error} />}
      </Card>

      {rows.length > 0 && (
        <Card padding="none" className="overflow-x-auto">
          <div className="px-4 py-3 border-b border-line flex items-center justify-between text-xs">
            <span className="font-semibold text-ink">Pratinjau Staging ({rows.length} baris)</span>
            <span className="text-ink-muted">
              Valid: {rows.filter((r) => r.valid).length} · Bermasalah: {rows.filter((r) => !r.valid).length}
            </span>
          </div>
          <table className="w-full text-xs">
            <thead className="bg-canvas border-b border-line text-ink-secondary">
              <tr>
                <th className="text-left px-3 py-2">Baris</th>
                {headers.map((h) => <th key={h} className="text-left px-3 py-2">{h}</th>)}
                <th className="text-left px-3 py-2">Status Validasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.rowNum}>
                  <td className="px-3 py-2 font-mono">{r.rowNum}</td>
                  {headers.map((_, i) => <td key={i} className="px-3 py-2">{r.raw[i] ?? '—'}</td>)}
                  <td className="px-3 py-2">
                    <Badge tone={r.valid ? 'success' : 'danger'}>{r.message}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
};

export default ImportPage;
