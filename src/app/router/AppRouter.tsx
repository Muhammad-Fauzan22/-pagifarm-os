import React, { lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppLayout } from '@/app/layouts/AppLayout';
import { LoadingState, Card } from '@/components/ui';
import { RequirePermission } from '@/components/auth/RequirePermission';
import { ROUTE_PERMISSIONS } from '@/app/router/routePermissions';
import { useApp } from '@/app/providers/AppContext';
import { notebookReady } from '@/app/serverReady';
import { getSupabaseProductionStatus } from '@/repositories/supabase';
import { LoginPage } from '@/features/auth/LoginPage';
import { SetupOwnerPage } from '@/features/auth/SetupOwnerPage';

const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'));
const AreaDetailPage = lazy(() => import('@/features/area-detail/AreaDetailPage'));
const FarmMapPage = lazy(() => import('@/features/farm-map/FarmMapPage'));
const GrowingAreasPage = lazy(() => import('@/features/growing-areas/GrowingAreasPage'));
const CropsPage = lazy(() => import('@/features/crops/CropsPage'));
const NurseryPage = lazy(() => import('@/features/nursery/NurseryPage'));
const PlantingPage = lazy(() => import('@/features/planting/PlantingPage'));
const ForecastingPage = lazy(() => import('@/features/forecasting/ForecastingPage'));
const HarvestingPage = lazy(() => import('@/features/harvesting/HarvestingPage'));
const PackingPage = lazy(() => import('@/features/packing/PackingPage'));
const MonitoringPage = lazy(() => import('@/features/monitoring/MonitoringPage'));
const IncidentsPage = lazy(() => import('@/features/incidents/IncidentsPage'));
const TasksPage = lazy(() => import('@/features/tasks/TasksPage'));
const InventoryPage = lazy(() => import('@/features/inventory/InventoryPage'));
const PurchasingPage = lazy(() => import('@/features/purchasing/PurchasingPage'));
const SalesPage = lazy(() => import('@/features/sales/SalesPage'));
const CustomersPage = lazy(() => import('@/features/customers/CustomersPage'));
const ReceivablesPage = lazy(() => import('@/features/receivables/ReceivablesPage'));
const TrainingPage = lazy(() => import('@/features/training/TrainingPage'));
const FinancePage = lazy(() => import('@/features/finance/FinancePage'));
const ReportsPage = lazy(() => import('@/features/reporting/ReportsPage'));
const ImportPage = lazy(() => import('@/features/import/ImportPage'));
const AuditPage = lazy(() => import('@/features/audit/AuditPage'));
const UsersPage = lazy(() => import('@/features/user-management/UsersPage'));
const WebsiteManagerPage = lazy(() => import('@/features/website/WebsiteManagerPage'));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'));
const InstallationPage = lazy(() => import('@/features/installation/InstallationPage'));
const NotesPage = lazy(() => import('@/features/notes/NotesPage'));
const PricesPage = lazy(() => import('@/features/prices/PricesPage'));
const NotificationsPage = lazy(() => import('@/features/notifications/NotificationsPage'));

/** Halaman yang dipakai di kebun. Diunduh lebih dulu supaya tetap terbuka saat sinyal hilang. */
const FIELD_PAGES = [
  () => import('@/features/notes/NotesPage'),
  () => import('@/features/dashboard/DashboardPage'), () => import('@/features/monitoring/MonitoringPage'), () => import('@/features/area-detail/AreaDetailPage'),
  () => import('@/features/farm-map/FarmMapPage'), () => import('@/features/planting/PlantingPage'), () => import('@/features/tasks/TasksPage'), () => import('@/features/incidents/IncidentsPage'),
];

const guard = (path: string, moduleName: string, element: React.ReactElement) => (
  <RequirePermission permission={ROUTE_PERMISSIONS[path]} moduleName={moduleName}>
    {element}
  </RequirePermission>
);

export const AppRouter: React.FC = () => {
  const { isReady, dataMode, isAuthenticated, fieldCopyAt, needsOwnerSetup } = useApp();
  const supaStatus = getSupabaseProductionStatus();
  useEffect(() => {
    if (!isAuthenticated || dataMode !== 'supabase' || !navigator.onLine) return;
    const timer = setTimeout(() => { void (async () => { for (const load of FIELD_PAGES) await load().catch(() => undefined); })(); }, 5000);
    return () => clearTimeout(timer);
  }, [isAuthenticated, dataMode]);

  if (dataMode === 'supabase' && !supaStatus.configured) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas p-4">
        <Card className="max-w-lg w-full space-y-3">
          <h1 className="text-xl font-semibold text-forest">Konfigurasi PagiFarm Diperlukan</h1>
          <p className="text-sm text-ink-secondary">
            {supaStatus.message}
          </p>
          <div className="rounded-input bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
            Sistem menerapkan <strong>fail-closed</strong>: tidak ada akses baca/tulis ke IndexedDB lokal dan tidak ada perpindahan diam-diam ke mode demo saat <code>VITE_DATA_MODE=supabase</code>.
          </div>
          <div className="rounded-input bg-canvas border border-line p-3 text-xs font-mono text-ink space-y-1">
            <div>VITE_DATA_MODE=supabase</div>
            <div>VITE_SUPABASE_URL=https://proyek-anda.supabase.co</div>
            <div>VITE_SUPABASE_PUBLISHABLE_KEY=eyJ...</div>
          </div>
        </Card>
      </div>
    );
  }

  if (!isReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <LoadingState label="Menyiapkan PagiFarm OS..." />
      </div>
    );
  }

  if (needsOwnerSetup) {
    return <SetupOwnerPage />;
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={fieldCopyAt ? <Navigate to="/monitoring?tampilan=putaran" replace /> : guard('/', 'Beranda', <DashboardPage />)} />
            <Route path="/peta-kebun" element={guard('/peta-kebun', 'Peta Kebun', <FarmMapPage />)} />
            <Route path="/meja/:id" element={<AreaDetailPage />} />
            <Route path="/area-tanam" element={guard('/area-tanam', 'Data Kebun', <GrowingAreasPage />)} />
            <Route path="/komoditas" element={guard('/komoditas', 'Komoditas', <CropsPage />)} />
            <Route path="/persemaian" element={guard('/persemaian', 'Persemaian', <NurseryPage />)} />
            <Route path="/penanaman" element={guard('/penanaman', 'Penanaman', <PlantingPage />)} />
            <Route path="/estimasi-panen" element={guard('/estimasi-panen', 'Estimasi Panen', <ForecastingPage />)} />
            <Route path="/realisasi-panen" element={guard('/realisasi-panen', 'Realisasi Panen', <HarvestingPage />)} />
            <Route path="/pengemasan" element={guard('/pengemasan', 'Sortasi & Pengemasan', <PackingPage />)} />
            <Route path="/monitoring" element={guard('/monitoring', 'Monitoring Kebun', <MonitoringPage />)} />
            <Route path="/temuan" element={guard('/temuan', 'Temuan & Masalah', <IncidentsPage />)} />
            <Route path="/tugas" element={guard('/tugas', 'Tugas Tim', <TasksPage />)} />
            <Route path="/persediaan" element={guard('/persediaan', 'Persediaan', <InventoryPage />)} />
            <Route path="/pembelian" element={guard('/pembelian', 'Pembelian', <PurchasingPage />)} />
            <Route path="/penjualan" element={guard('/penjualan', 'Penjualan', <SalesPage />)} />
            <Route path="/pelanggan" element={guard('/pelanggan', 'Pelanggan', <CustomersPage />)} />
            <Route path="/piutang" element={guard('/piutang', 'Piutang', <ReceivablesPage />)} />
            <Route path="/pelatihan" element={guard('/pelatihan', 'Pelatihan & Bisdev', <TrainingPage />)} />
            <Route path="/kalender" element={<Navigate to="/#agenda" replace />} />
            <Route path="/arus-kas" element={guard('/arus-kas', 'Arus Kas', <FinancePage key="cashflow" view="cashflow" />)} />
            <Route path="/pemasukan" element={guard('/pemasukan', 'Pemasukan', <FinancePage key="income" view="income" />)} />
            <Route path="/pengeluaran" element={guard('/pengeluaran', 'Pengeluaran', <FinancePage key="expense" view="expense" />)} />
            <Route path="/analisis-keuangan" element={guard('/analisis-keuangan', 'Analisis Keuangan', <FinancePage key="analytics" view="analytics" />)} />
            <Route path="/laporan" element={guard('/laporan', 'Laporan', <ReportsPage />)} />
            <Route path="/impor" element={guard('/impor', 'Impor Data', <ImportPage />)} />
            <Route path="/riwayat-aktivitas" element={guard('/riwayat-aktivitas', 'Riwayat Aktivitas', <AuditPage />)} />
            <Route path="/pengguna" element={guard('/pengguna', 'Pengguna', <UsersPage />)} />
            <Route path="/website" element={guard('/website', 'Website', <WebsiteManagerPage />)} />
            <Route path="/pengaturan" element={guard('/pengaturan', 'Pengaturan', <SettingsPage />)} />
            <Route path="/pengaturan/instalasi" element={guard('/pengaturan/instalasi', 'Instalasi Aplikasi', <InstallationPage />)} />
            {notebookReady && <Route path="/catatan" element={guard('/catatan', 'Catatan', <NotesPage />)} />}
            {notebookReady && <Route path="/harga" element={guard('/harga', 'Daftar Harga', <PricesPage />)} />}
            <Route path="/notifikasi" element={guard('/notifikasi', 'Notifikasi', <NotificationsPage />)} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
    </BrowserRouter>
  );
};
