import { ROLE_LABELS } from '@/domain/constants';
import {askConfirm} from '@/components/ui/confirm';
import { serverReady } from '@/app/serverReady';
import {TrainingMaster} from '@/features/training/BookingPanel';
import { appEnv } from '@/lib/env';
import { CURRENT_RELEASE } from '@/domain/appRelease';
import { UpdateSettings } from '@/features/updates/UpdateShell';
import { BackupSettings } from './BackupSettings';
import { InvoiceProfileSettings } from './InvoiceProfileSettings';
import { HarvestGradeSettings } from "./HarvestGradeSettings";
import React, { useState } from 'react';
import { RefreshCw, Trash2, Database, LogOut, ShieldCheck, Info } from 'lucide-react';
import { useApp } from '@/app/providers/AppContext';
import { clearDemoDatabase } from '@/repositories/local/store';
import { getSupabaseProductionStatus } from '@/repositories/supabase';
import { Badge, Button, Card, PageHeader } from '@/components/ui';
import { InstallAppButton } from '@/features/installation/InstallAppButton';
import { DynamicOptionsEditor } from '@/features/settings/DynamicOptionsEditor';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const SettingsPage: React.FC = () => {
  const { currentUser, logout, dataMode, resetDemo, notify, refreshDemo } = useApp();
  const [busy, setBusy] = useState(false);
  const supa = getSupabaseProductionStatus();

  const handleReset = async () => {
    if (!(await askConfirm('Atur ulang seluruh data simulasi ke kondisi awal? Perubahan lokal akan diganti.', 'Atur ulang', true))) return;
    setBusy(true);
    try {
      await resetDemo();
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    if (!(await askConfirm('Kosongkan seluruh data simulasi di penyimpanan lokal browser ini?', 'Kosongkan', true))) return;
    setBusy(true);
    try {
      await clearDemoDatabase();
      refreshDemo();
      notify('Data lokal telah dikosongkan. Gunakan "Pulihkan Data Demo" untuk mengisi ulang.', 'info');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await logout();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader
        title="Pengaturan"
        subtitle="Profil akun, cadangan data, dan isi pilihan di formulir."
      />

      {/* Profil Akun Card (Mobile-friendly, inspired by clean Planner Settings) */}
      <Card className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-full bg-forest text-on-brand flex items-center justify-center font-bold text-base shrink-0">
              {getInitials(currentUser.fullName)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-ink truncate">{currentUser.fullName}</h2>
                <Badge tone="forest">{ROLE_LABELS[currentUser.role]}</Badge>
              </div>
              <p className="text-xs text-ink-secondary truncate mt-0.5">
                {currentUser.email || 'Email belum diatur'}
              </p>
            </div>
          </div>
          <Button variant="outline" disabled={busy} onClick={handleLogout} className="shrink-0">
            <LogOut className="w-4 h-4" /> Keluar Akun
          </Button>
        </div>

        <div className="divide-y divide-border rounded-xl border border-border overflow-hidden text-sm">
          <div className="flex items-center justify-between px-3.5 py-2.5 bg-surface">
            <span className="inline-flex items-center gap-2 text-ink-secondary">
              <ShieldCheck className="w-4 h-4 text-forest" /> Hak Akses
            </span>
            <span className="font-medium text-ink">{ROLE_LABELS[currentUser.role]}</span>
          </div>
          <div className="flex items-center justify-between px-3.5 py-2.5 bg-surface">
            <span className="inline-flex items-center gap-2 text-ink-secondary">
              <Info className="w-4 h-4 text-forest" /> Tema & Zona Waktu
            </span>
            <span className="text-ink-secondary text-xs">Terang · Asia/Jakarta (WIB)</span>
          </div>
          <div className="flex items-center justify-between px-3.5 py-2.5 bg-surface">
            <span className="text-ink-secondary">Versi Aplikasi</span>
            <span className="font-mono text-xs text-ink">{CURRENT_RELEASE.version}</span>
          </div>
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-forest" />
            <h2 className="text-base font-semibold text-ink">Status Mode Data</h2>
          </div>
          <Badge tone={dataMode === 'demo' ? 'warning' : 'success'}>
            {dataMode === 'demo' ? 'Mode Demo — Data Simulasi' : appEnv.appEnv==='staging'?'Mode Staging Supabase':'Mode Produksi Supabase'}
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
        <div>Nama Aplikasi: <strong className="text-ink">PagiFarm OS v{CURRENT_RELEASE.version}</strong></div>
        <div>Pengembang: <strong className="text-ink">Verkanta Digital</strong></div>
        <div>Lokasi Operasional: <strong className="text-ink">Bogor, Jawa Barat, Indonesia</strong></div>
        <div>Zona Waktu & Format: <strong className="text-ink">Asia/Jakarta · id-ID · IDR</strong></div>
        <div>Integrasi AI Opsional: <strong className="text-ink">Nonaktif secara default (tidak wajib)</strong></div>
      </Card>

      <BackupSettings />
      {serverReady && <InvoiceProfileSettings />}
      <UpdateSettings />
      <DynamicOptionsEditor />
      <HarvestGradeSettings />
      <TrainingMaster/>

      <Card className="space-y-3">
        <h2 className="text-base font-semibold text-ink">Instal Aplikasi</h2>
        <p className="text-sm text-ink-secondary">Tambahkan PagiFarm OS ke layar utama tanpa toko aplikasi.</p>
        <InstallAppButton />
      </Card>
    </div>
  );
};

export default SettingsPage;
