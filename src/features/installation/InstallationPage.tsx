import { UpdateSettings } from '@/features/updates/UpdateShell';
import { Card, PageHeader } from '@/components/ui';
import { InstallAppButton } from './InstallAppButton';

export default function InstallationPage() {
  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title="Instal Aplikasi" subtitle="Akses PagiFarm OS langsung dari layar utama perangkat Anda." />
      <UpdateSettings />
      <Card className="space-y-3">
        <h2 className="text-base font-semibold text-ink">PagiFarm OS</h2>
        <p className="text-sm text-ink-secondary">Tidak perlu Play Store atau App Store. Gunakan akun PagiFarm yang sama setelah instalasi.</p>
        <InstallAppButton />
        <p className="text-xs text-ink-muted">Koneksi internet tetap diperlukan untuk sinkronisasi data produksi.</p>
      </Card>
    </div>
  );
}
