import React, { useState } from 'react';
import { RefreshCw, Trash2, Database } from 'lucide-react';
import { useApp } from '@/app/providers/AppContext';
import { clearDemoDatabase } from '@/repositories/local/store';
import { getSupabaseProductionStatus } from '@/repositories/supabase';
import { Badge, Button, Card, PageHeader } from '@/components/ui';

export const SettingsPage: React.FC = () => {
  const { dataMode, resetDemo, notify, refreshDemo } = useApp();
  const [busy, setBusy] = useState(false);
  const supa = getSupabaseProductionStatus();

  const handleReset = async () => {
    if (!window.confirm('Atur ulang seluruh data simulasi ke kondisi awal? Perubahan lokal akan diganti.')) return;
    setBusy(true);
    try {
      await resetDemo();
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    if (!window.confirm('Kosongkan seluruh data simulasi di penyimpanan lokal browser ini?')) return;
    setBusy(true);
    try {
      await clearDemoDatabase();
      refreshDemo();
      notify('Data lokal telah dikosongkan. Gunakan "Pulihkan Data Demo" untuk mengisi ulang.', 'info');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader
        title="Pengaturan Sistem"
        subtitle="Konfigurasi mode data, manajemen data simulasi lokal, dan informasi aplikasi."
      />

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-forest" />
            <h2 className="text-base font-semibold text-ink">Status Mode Data</h2>
          </div>
          <Badge tone={dataMode === 'demo' ? 'warning' : 'success'}>
            {dataMode === 'demo' ? 'Mode Demo — Data Simulasi' : 'Mode Produksi Supabase'}
          </Badge>
        </div>
        <p className="text-sm text-ink-secondary">{supa.message}</p>
        {dataMode === 'demo' && (
          <div className="flex flex-wrap gap-2 pt-2">
            <Button variant="secondary" disabled={busy} onClick={handleReset}>
              <RefreshCw className="w-4 h-4" /> Atur Ulang / Pulihkan Data Demo
            </Button>
            <Button variant="outline" disabled={busy} onClick={handleClear}>
              <Trash2 className="w-4 h-4" /> Kosongkan Data Lokal
            </Button>
          </div>
        )}
      </Card>

      <Card className="space-y-2 text-sm text-ink-secondary">
        <h2 className="text-base font-semibold text-ink">Informasi Aplikasi</h2>
        <div>Nama Aplikasi: <strong className="text-ink">PagiFarm OS v1.0.0</strong></div>
        <div>Pengembang: <strong className="text-ink">Verkanta Digital</strong></div>
        <div>Lokasi Operasional: <strong className="text-ink">Bogor, Jawa Barat, Indonesia</strong></div>
        <div>Zona Waktu & Format: <strong className="text-ink">Asia/Jakarta · id-ID · IDR</strong></div>
        <div>Integrasi AI Opsional: <strong className="text-ink">Nonaktif secara default (tidak wajib)</strong></div>
      </Card>

      <Card className="space-y-2 text-xs text-ink-secondary">
        <h2 className="text-sm font-semibold text-ink">Panduan Instalasi PWA di Perangkat</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li><strong>Android Chrome:</strong> Buka menu titik tiga di pojok kanan atas, pilih “Instal aplikasi” atau “Tambahkan ke layar utama”.</li>
          <li><strong>iPhone Safari:</strong> Ketuk ikon Bagikan (Share), lalu pilih “Tambahkan ke Layar Utama”.</li>
          <li><strong>Desktop Chrome / Edge:</strong> Klik ikon instal di sisi kanan bilah alamat browser.</li>
        </ul>
      </Card>
    </div>
  );
};

export default SettingsPage;
