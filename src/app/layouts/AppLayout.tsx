import { serverReady } from '@/app/serverReady';
import { PendingMonitoringSender } from '@/features/monitoring/PendingMonitoring';
import { claimDevice } from '@/features/notifications/phonePush';
import {useMediaUpload} from '@/features/website/uploadState';
import {readSync,subscribeSync} from '@/repositories/cloud/syncState';
import { appEnv } from '@/lib/env';
import { RouteLoadBoundary } from '@/app/router/RouteLoadBoundary';
import { LoadingState } from '@/components/ui';
import { CURRENT_RELEASE } from '@/domain/appRelease';
import React, { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Map,
  Sprout,
  Flower2,
  CalendarClock,
  Scissors,
  Activity,
  AlertTriangle,
  CheckSquare,
  Warehouse,
  ShoppingCart,
  ShoppingBag,
  Users,
  Receipt,
  GraduationCap,
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  LineChart,
  FileBarChart2,
  History,
  Grid,
  BookOpen,
  UserCog,
  Settings,
  Bell,
  Plus,
  ChevronDown,
  ChevronRight,
  WifiOff,
  Menu,
  X,
  Upload,
  KeyRound,
  LogOut,
  Download,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/repositories/local/db';
import { useApp } from '@/app/providers/AppContext';
import { visibleNotification, notificationRead, isScheduled } from '@/domain/coordination';
import { PageGuideButton } from '@/components/ui/PageGuideButton';
import { ROLE_LABELS } from '@/domain/constants';
import type { Permission } from '@/domain/policies';
import { formatDateLong, getJakartaToday } from '@/utils/format';
import { AccountSecurityModal } from '@/features/auth/AccountSecurityModal';
import { SkipLink, ThemeToggle, GlassOverlay } from '@/design-system/primitives';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: Permission;
}

interface NavGroup {
  key: string;
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    key: 'ringkasan',
    title: 'RINGKASAN',
    items: [
      { label: 'Dashboard', to: '/', icon: LayoutDashboard },
      { label: 'Peta Kebun', to: '/peta-kebun', icon: Map, permission: 'map.view' },
    ],
  },
  {
    key: 'produksi',
    title: 'PRODUKSI',
    items: [
      { label: 'Persemaian', to: '/persemaian', icon: Sprout, permission: 'planting.view' },
      { label: 'Penanaman', to: '/penanaman', icon: Flower2, permission: 'planting.view' },
      { label: 'Estimasi Panen', to: '/estimasi-panen', icon: CalendarClock, permission: 'forecast.view' },
      { label: 'Realisasi Panen', to: '/realisasi-panen', icon: Scissors, permission: 'harvest.view' },
      { label: 'Sortasi & Pengemasan', to: '/pengemasan', icon: Warehouse, permission: 'packing.manage' },
    ],
  },
  {
    key: 'operasional',
    title: 'OPERASIONAL',
    items: [
      { label: 'Monitoring Kebun', to: '/monitoring', icon: Activity, permission: 'monitoring.record' },
      { label: 'Temuan & Masalah', to: '/temuan', icon: AlertTriangle, permission: 'incidents.view' },
      { label: 'Tugas Tim', to: '/tugas', icon: CheckSquare, permission: 'tasks.view' },
      { label: 'Persediaan', to: '/persediaan', icon: Warehouse, permission: 'inventory.view' },
      { label: 'Pembelian', to: '/pembelian', icon: ShoppingCart, permission: 'purchasing.manage' },
    ],
  },
  {
    key: 'komersial',
    title: 'KOMERSIAL',
    items: [
      { label: 'Penjualan', to: '/penjualan', icon: ShoppingBag, permission: 'sales.view' },
      { label: 'Pelanggan', to: '/pelanggan', icon: Users, permission: 'customers.view' },
      { label: 'Piutang', to: '/piutang', icon: Receipt, permission: 'receivables.view' },
      { label: 'Pelatihan', to: '/pelatihan', icon: GraduationCap, permission: 'training.view' },
    ],
  },
  {
    key: 'keuangan',
    title: 'KEUANGAN',
    items: [
      { label: 'Arus Kas', to: '/arus-kas', icon: Wallet, permission: 'finance.view' },
      { label: 'Pemasukan', to: '/pemasukan', icon: ArrowDownLeft, permission: 'finance.view' },
      { label: 'Pengeluaran', to: '/pengeluaran', icon: ArrowUpRight, permission: 'finance.view' },
      { label: 'Analisis Keuangan', to: '/analisis-keuangan', icon: LineChart, permission: 'finance.view' },
    ],
  },
  {
    key: 'analisis',
    title: 'ANALISIS',
    items: [
      { label: 'Laporan', to: '/laporan', icon: FileBarChart2, permission: 'reports.view' },
      { label: 'Impor Data', to: '/impor', icon: Upload, permission: 'import.manage' },
      { label: 'Riwayat Aktivitas', to: '/riwayat-aktivitas', icon: History, permission: 'audit.view' },
    ],
  },
  {
    key: 'pengaturan',
    title: 'PENGATURAN',
    items: [
      { label: 'Data Kebun', to: '/area-tanam', icon: Grid, permission: 'areas.manage' },
      { label: 'Master Komoditas', to: '/komoditas', icon: BookOpen, permission: 'planting.view' },
      { label: 'Manajemen Pengguna', to: '/pengguna', icon: UserCog, permission: 'users.manage' },
      { label: 'Content / Website Manager', to: '/website', icon: BookOpen, permission: 'cms.manage' },
      { label: 'Pengaturan Sistem', to: '/pengaturan', icon: Settings, permission: 'settings.manage' },
      { label: 'Instal Aplikasi', to: '/pengaturan/instalasi', icon: Download },
    ],
  },
];

const PHONE_ORDER = ['/peta-kebun', '/tugas', '/arus-kas', '/penjualan', '/piutang', '/pelanggan', '/temuan'];
const PHONE_LABELS: Record<string, string> = { '/peta-kebun': 'Kebun', '/tugas': 'Tugas', '/temuan': 'Temuan' };
const PhoneLink = ({ item: { to, label, icon: Icon } }: { item: NavItem }) => (
  <NavLink to={to} className={({ isActive }) => clsx('flex flex-col items-center justify-center min-h-[48px] text-[11px] font-medium gap-0.5', isActive ? 'text-forest' : 'text-ink-muted')}>
    <Icon className="w-5 h-5" />
    <span>{PHONE_LABELS[to] ?? label}</span>
  </NavLink>
);

export const AppLayout: React.FC = () => {
  const uploading=useMediaUpload();
  const sync=React.useSyncExternalStore(subscribeSync,readSync);
  const { dataMode, isOnline, currentUser, logout, can } = useApp();
  const openLink = useNavigate();
  useEffect(() => { void claimDevice().catch(() => undefined); }, [currentUser.id]);
  useEffect(() => {
    // Notifikasi HP yang diketuk saat aplikasi sudah terbuka.
    const open = (e: MessageEvent) => { if (e.data?.type === 'PF_OPEN' && /^\/(?![/\\])/.test(e.data.link)) openLink(e.data.link); };
    navigator.serviceWorker?.addEventListener('message', open);
    return () => navigator.serviceWorker?.removeEventListener('message', open);
  }, [openLink]);
  const navigate = useNavigate();
  const location = useLocation();
  // This shell stays mounted across lazy routes. Session-only preferences
  // preserve a user's navigation position after a PWA refresh as well.
  const navKey = 'pf-nav-v2:' + currentUser.id;
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const defaults = { ringkasan: true, produksi: true, operasional: true, komersial: true, keuangan: true, analisis: false, pengaturan: false };
    try {
      const saved = JSON.parse(sessionStorage.getItem(navKey) || '{}');
      for (const key of Object.keys(defaults) as (keyof typeof defaults)[]) {
        if (typeof saved?.[key] === 'boolean') defaults[key] = saved[key];
      }
    } catch { /* storage unavailable */ }
    const active = NAV_GROUPS.find(g => g.items.some(i => i.to === location.pathname));
    if(active) defaults[active.key as keyof typeof defaults] = true;
    return defaults;
  });
  const barRef=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{
    const bar=barRef.current,root=bar?.closest<HTMLElement>('.pf-app');
    if(!bar||!root||typeof ResizeObserver==='undefined')return;
    let title:HTMLElement|null=null;
    const measure=()=>{root.style.setProperty('--bar',bar.offsetHeight+'px');root.style.setProperty('--heading-height',(title?.offsetHeight??0)+'px');};
    const ro=new ResizeObserver(measure);ro.observe(bar);
    const sync=()=>{const next=root.querySelector<HTMLElement>('main .pf-page-heading');if(next!==title){if(title)ro.unobserve(title);title=next;if(title)ro.observe(title);measure();}};
    const observer=new MutationObserver(sync);observer.observe(root,{subtree:true,childList:true});sync();
    return()=>{observer.disconnect();ro.disconnect();};
  },[]);
  const navRef = useRef<HTMLElement>(null);
  const mobileScroll = useRef(0);
  useLayoutEffect(() => {
    try { if(navRef.current) navRef.current.scrollTop = Number(sessionStorage.getItem(navKey + ':scroll') || '0'); } catch { /* storage unavailable */ }
  }, [navKey]);
  useEffect(() => {
    try { sessionStorage.setItem(navKey, JSON.stringify(expanded)); } catch { /* storage unavailable */ }
  }, [expanded, navKey]);
  useEffect(() => {
    const active = NAV_GROUPS.find(g => g.items.some(i => i.to === location.pathname));
    if (active) setExpanded(previous => previous[active.key] ? previous : {...previous, [active.key]: true});
  }, [location.pathname]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  const unreadCount = useLiveQuery(async () => {
    const [all,staff]=await Promise.all([db.notifications.toArray(),db.staff.toArray()]);
    return all.filter(n=>!isScheduled(n)&&visibleNotification(n,currentUser,staff)&&!notificationRead(n,currentUser.id)).length;
  }, [currentUser.id,currentUser.role,currentUser.permissionOverrides]) ?? 0;

  const visibleGroups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.permission || can(i.permission)),
  })).filter((g) => g.items.length > 0);

  // Dua menu bawah di HP mengikuti pekerjaan tiap peran, bukan selalu Kebun dan Tugas.
  const mine = visibleGroups.flatMap((g) => g.items);
  const phoneLinks = PHONE_ORDER.map((to) => mine.find((i) => i.to === to)).filter((i): i is NavItem => Boolean(i)).slice(0, 2);
  const quickActions = [
    { label: 'Catat Monitoring', to: '/monitoring?action=new', permission: 'monitoring.record' as Permission },
    { label: 'Tambah Penanaman', to: '/penanaman?action=new', permission: 'planting.manage' as Permission },
    { label: 'Catat Panen', to: '/realisasi-panen?action=new', permission: 'harvest.record' as Permission },
    { label: 'Buat Pesanan', to: '/penjualan?action=new', permission: 'sales.manage' as Permission },
    { label: 'Laporkan Temuan', to: '/temuan?action=new', permission: 'incidents.view' as Permission },
    { label: 'Catat Pengeluaran', to: '/pengeluaran?action=new', permission: 'finance.manage' as Permission },
  ].filter((a) => can(a.permission));

  const toggleGroup = (key: string) =>
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="min-h-screen flex bg-canvas text-ink pf-app">
      <SkipLink targetId="main-content" />
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[252px] lg:fixed lg:inset-y-0 bg-surface border-r border-line z-30 no-print">
        <div className="flex items-center gap-3 px-4 h-16 border-b border-line shrink-0">
          <div className="w-9 h-9 rounded-input bg-forest flex items-center justify-center shrink-0">
            <img src="/assets/pagifarm-logo.webp" className="w-full h-full rounded-lg object-contain bg-white" alt="Logo PagiFarm" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-forest leading-tight truncate">PagiFarm OS</div>
            <div className="text-[11px] text-ink-muted leading-tight truncate">Bogor · Hidroponik</div>
          </div>
        </div>

        <nav ref={navRef} onScroll={e=>{try{sessionStorage.setItem(navKey + ':scroll',String(e.currentTarget.scrollTop));}catch{/* storage unavailable */}}} className="flex-1 overflow-y-auto px-3 py-3 space-y-3" aria-label="Navigasi utama">
          {visibleGroups.map((group) => {
            const isOpen = expanded[group.key] ?? true;
            return (
              <div key={group.key}>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.key)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-semibold tracking-wider text-ink-muted hover:text-ink"
                >
                  <span>{group.title}</span>
                  {isOpen ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                </button>
                {isOpen && (
                  <div className="mt-1 space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.to === '/'}
                          className={({ isActive }) =>
                            clsx(
                              'flex items-center gap-2.5 px-2.5 py-2 rounded-input text-[13px] font-medium transition-colors',
                              isActive
                                ? 'bg-forest-surface text-forest'
                                : 'text-ink-secondary hover:bg-canvas hover:text-ink'
                            )
                          }
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t border-line shrink-0">
          <div className="text-[11px] text-ink-muted px-2">Dikembangkan oleh Verkanta Digital · v{CURRENT_RELEASE.version}</div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 lg:pl-[252px] flex flex-col min-w-0">
        {/* Local Mode Banner */}
        {appEnv.appEnv==='staging'&&<div className="bg-amber-100 text-amber-900 text-xs px-4 py-2 font-semibold">STAGING — Khusus pengujian. Jangan masukkan data operasional asli.</div>}
        {dataMode === 'demo' && (
          <div className="bg-forest text-on-brand text-xs px-4 py-1.5 flex items-center justify-between gap-2 no-print">
            <span className="font-medium truncate">Mode Lokal — Data tersimpan di perangkat ini dan tidak aman terhadap orang yang memegang perangkat.</span>
            <span className="hidden sm:inline opacity-90">
              Akun: {currentUser.username ?? currentUser.email}
            </span>
          </div>
        )}

        {/* Offline Banner */}
        <PendingMonitoringSender />
        {!isOnline && (
          <div className="bg-amber-100 border-b border-amber-300 text-amber-900 text-xs px-4 py-2 flex items-center gap-2 no-print">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{serverReady ? 'Sedang offline. Catatan monitoring tetap bisa disimpan dan terkirim sendiri nanti; perubahan lain menunggu internet.' : 'Sedang offline. Perubahan belum bisa disimpan sampai internet tersambung.'}</span>
          </div>
        )}

        {/* Top Header */}
        <header ref={barRef} className="sticky top-0 z-20 no-print">
          <GlassOverlay className="h-14 px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-input text-ink-secondary hover:bg-canvas"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-ink-muted hidden sm:block">
                {formatDateLong(getJakartaToday())} · Bogor
              </div>
              <div className="text-sm font-semibold text-forest lg:hidden truncate">PagiFarm OS</div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span role="status" title="Status permintaan terakhir. Jika gagal, periksa data sebelum mencoba lagi."
              className={clsx('inline-flex text-[11px] whitespace-nowrap font-medium px-1 sm:px-2 py-1 rounded-full border',
                !isOnline || sync.startsWith('Gagal') ? 'bg-amber-50 text-amber-900 border-amber-200'
                : sync==='Menyimpan'||sync==='Memuat' ? 'bg-canvas text-ink-secondary border-line'
                : 'bg-emerald-50 text-emerald-900 border-emerald-200')}>
              {!isOnline?'Offline':uploading?'Mengunggah…':dataMode==='supabase'?sync:'Lokal'}
            </span>

            {quickActions.length > 0 && (
              <button
                type="button"
                onClick={() => setQuickAddOpen(true)}
                className="inline-flex items-center gap-1.5 bg-forest hover:bg-forest-hover text-on-brand text-xs font-medium px-3 py-1.5 rounded-input min-h-[36px]"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Aksi Cepat</span>
              </button>
            )}

            <PageGuideButton
              pageKey={
                location.pathname.startsWith('/persemaian') ? 'nursery' :
                location.pathname.startsWith('/penanaman') ? 'planting' :
                location.pathname.startsWith('/realisasi-panen') ? 'harvest' :
                location.pathname.startsWith('/monitoring') ? 'monitoring' :
                location.pathname.startsWith('/persediaan') ? 'inventory' :
                location.pathname.startsWith('/keuangan') ? 'finance' :
                location.pathname.startsWith('/pengaturan') ? 'settings' :
                'dashboard'
              }
            />

            <ThemeToggle />

            <button
              type="button"
              onClick={() => navigate('/notifikasi')}
              className="relative p-2 rounded-input text-ink-secondary hover:bg-canvas"
              aria-label="Notifikasi"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-status-danger text-white text-[10px] font-semibold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-line">
              <div className="w-8 h-8 rounded-full bg-forest-surface text-forest font-semibold text-xs flex items-center justify-center">
                {currentUser.fullName.slice(0, 2).toUpperCase()}
              </div>
              <div className="leading-tight hidden md:block">
                <div className="text-xs font-semibold text-ink max-w-[130px] truncate">
                  {currentUser.fullName}
                </div>
                <div className="text-[11px] text-ink-muted">{ROLE_LABELS[currentUser.role]}</div>
              </div>
              <button
                type="button"
                onClick={() => setPasswordModalOpen(true)}
                className="p-2 rounded-input text-ink-secondary hover:bg-canvas hover:text-forest"
                title="Ganti kata sandi"
                aria-label="Ganti kata sandi"
              >
                <KeyRound className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="p-2 rounded-input text-ink-secondary hover:bg-red-50 hover:text-status-danger"
                title="Keluar akun"
                aria-label="Keluar akun"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
          </GlassOverlay>
        </header>

        {/* Main Content */}
        <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 p-4 sm:p-5 lg:p-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto focus:outline-none">
          <RouteLoadBoundary><Suspense fallback={<LoadingState label="Memuat halaman..." />}><Outlet /></Suspense></RouteLoadBoundary>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-line grid grid-flow-col auto-cols-fr px-1 pt-1 pb-safe no-print"
        aria-label="Navigasi bawah"
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            clsx(
              'flex flex-col items-center justify-center min-h-[48px] text-[11px] font-medium gap-0.5',
              isActive ? 'text-forest' : 'text-ink-muted'
            )
          }
        >
          <LayoutDashboard className="w-5 h-5" />
          <span>Beranda</span>
        </NavLink>
        {phoneLinks[0] && <PhoneLink item={phoneLinks[0]} />}
        {quickActions.length > 0 &&         <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          className="flex flex-col items-center justify-center min-h-[48px] text-[11px] font-medium text-forest gap-0.5"
        >
          <span className="w-9 h-9 -mt-4 rounded-full bg-forest text-on-brand flex items-center justify-center shadow-md">
            <Plus className="w-5 h-5" />
          </span>
          <span>Tambah</span>
        </button>}
        {phoneLinks[1] && <PhoneLink item={phoneLinks[1]} />}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={clsx(
            'flex flex-col items-center justify-center min-h-[48px] text-[11px] font-medium gap-0.5',
            mobileMenuOpen ? 'text-forest' : 'text-ink-muted'
          )}
        >
          <Menu className="w-5 h-5" />
          <span>Lainnya</span>
        </button>
      </nav>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-ink/40 flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="w-[82vw] max-w-[300px] bg-surface h-full flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-4 h-14 border-b border-line">
              <span className="font-bold text-forest">Menu PagiFarm OS</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-input text-ink-muted"
                aria-label="Tutup menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-4 py-3 bg-forest-surface border-b border-line space-y-2">
              <div>
                <div className="text-sm font-semibold text-forest truncate">{currentUser.fullName}</div>
                <div className="text-[11px] text-ink-secondary">
                  {currentUser.username ?? currentUser.email} · {ROLE_LABELS[currentUser.role]}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setPasswordModalOpen(true);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-input bg-surface border border-line px-2.5 py-1.5 text-xs font-medium text-ink"
                >
                  <KeyRound className="w-3.5 h-3.5" /> Ganti Sandi
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void logout();
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-input bg-red-50 border border-red-200 px-2.5 py-1.5 text-xs font-medium text-status-danger"
                >
                  <LogOut className="w-3.5 h-3.5" /> Keluar
                </button>
              </div>
            </div>
            <nav aria-label="Navigasi seluler" ref={node=>{if(node)node.scrollTop=mobileScroll.current;}} onScroll={e=>{mobileScroll.current=e.currentTarget.scrollTop;}} className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
              {visibleGroups.map((group) => (
                <div key={group.key}>
                  <div className="px-2 py-1 text-[11px] font-semibold tracking-wider text-ink-muted">
                    {group.title}
                  </div>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = location.pathname === item.to;
                      return (
                        <button
                          key={item.to}
                          type="button"
                          onClick={() => {
                            navigate(item.to);
                            setMobileMenuOpen(false);
                          }}
                          className={clsx(
                            'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-input text-sm font-medium min-h-[44px]',
                            active ? 'bg-forest-surface text-forest' : 'text-ink-secondary'
                          )}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </div>
        </div>
      )}

      {/* Quick Action Modal */}
      {quickAddOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/40 p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickAddOpen(false);
          }}
        >
          <div className="w-full sm:max-w-sm bg-surface rounded-t-2xl sm:rounded-card border border-line shadow-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-ink">Aksi Cepat</h2>
              <button
                type="button"
                onClick={() => setQuickAddOpen(false)}
                className="p-1.5 rounded-input text-ink-muted"
                aria-label="Tutup aksi cepat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2">
              {quickActions.map((act) => (
                <button
                  key={act.to}
                  type="button"
                  onClick={() => {
                    setQuickAddOpen(false);
                    navigate(act.to);
                  }}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-input border border-line hover:bg-forest-surface hover:border-forest-soft text-sm font-medium text-ink min-h-[44px]"
                >
                  <span>{act.label}</span>
                  <Plus className="w-4 h-4 text-forest" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      <AccountSecurityModal
        open={passwordModalOpen || Boolean(currentUser.mustChangePassword)}
        forceChange={Boolean(currentUser.mustChangePassword)}
        onClose={() => setPasswordModalOpen(false)}
      />
    </div>
  );
};
