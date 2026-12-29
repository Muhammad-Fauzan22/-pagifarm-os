import { WorkNav } from '@/features/notes/WorkNav';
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
  Bell,
  Plus,
  ChevronDown,
  ChevronRight,
  WifiOff,
  Menu,
  X,
  KeyRound,
  LogOut,
  Search,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/repositories/local/db';
import { useApp } from '@/app/providers/AppContext';
import { visibleNotification, notificationRead, isScheduled } from '@/domain/coordination';
import { PageGuideButton } from '@/components/ui/PageGuideButton';
import { ROLE_LABELS } from '@/domain/constants';
import { NAV_GROUPS, QUICK_ACTIONS, type NavItem } from './navigation';
import { GlobalSearch } from '@/features/search/GlobalSearch';
import { guideKeyFor } from '@/domain/pageGuides';
import { formatDateLong, formatDateShort, getJakartaTime, getJakartaToday } from '@/utils/format';
import { lastSyncedAt } from '@/repositories/cloud/client';
import { AccountSecurityModal } from '@/features/auth/AccountSecurityModal';
import { SkipLink, ThemeToggle, GlassOverlay } from '@/design-system/primitives';

const PHONE_ORDER = ['/peta-kebun', '/tugas', '/arus-kas', '/penjualan', '/piutang', '/pelanggan', '/temuan'];
const PHONE_LABELS: Record<string, string> = { '/peta-kebun': 'Kebun', '/tugas': 'Tugas', '/temuan': 'Temuan' };
const PhoneLink = ({ item: { to, label, icon: Icon } }: { item: NavItem }) => (
  <NavLink to={to} className={({ isActive }) => clsx('flex flex-col items-center justify-center min-h-[48px] text-xs font-medium gap-0.5', isActive ? 'text-forest' : 'text-ink-muted')}>
    <Icon className="w-5 h-5" />
    <span>{PHONE_LABELS[to] ?? label}</span>
  </NavLink>
);

const copyTime = (iso: string) => formatDateShort(getJakartaToday(new Date(iso))) + ' pukul ' + getJakartaTime(new Date(iso)).slice(0, 5).replace(':', '.');
export const AppLayout: React.FC = () => {
  const uploading=useMediaUpload();
  const sync=React.useSyncExternalStore(subscribeSync,readSync);
  const { dataMode, isOnline, fieldCopyAt, currentUser, logout, can } = useApp();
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
  const [searchOpen, setSearchOpen] = useState(false);
  // Hasil pencarian bisa menuju halaman yang sedang terbuka. Halaman dimuat ulang supaya tabelnya membaca kata cari yang baru.
  const [visitNo, setVisitNo] = useState(0);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      // Formulir yang sedang diisi tidak ditinggalkan karena pintasan.
      if (!document.querySelector('[role="dialog"]')) setSearchOpen(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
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
  const quickActions = QUICK_ACTIONS.filter((a) => can(a.permission));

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
            <div className="text-xs text-ink-muted leading-tight truncate">Bogor · Hidroponik</div>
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
                  className="w-full flex items-center justify-between px-2 py-1 text-xs font-semibold tracking-wider text-ink-muted hover:text-ink"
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
                          end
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
          {mine.some(m=>m.to==='/catatan')&&<WorkNav/>}
        </nav>

        <div className="p-3 border-t border-line shrink-0">
          <div className="text-xs text-ink-muted px-2">Dikembangkan oleh Verkanta Digital · v{CURRENT_RELEASE.version}</div>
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
        {fieldCopyAt ? (
          <div role="status" className="bg-amber-100 border-b border-amber-300 text-amber-900 text-xs px-4 py-2 flex items-center gap-2 no-print">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Belum terhubung. Yang tampil salinan data kebun {copyTime(fieldCopyAt)}. Monitoring tetap bisa dicatat dan terkirim sendiri nanti. Menu lain kembali setelah ada internet.</span>
          </div>
        ) : !isOnline && (
          <div className="bg-amber-100 border-b border-amber-300 text-amber-900 text-xs px-4 py-2 flex items-center gap-2 no-print">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{dataMode === 'supabase' && lastSyncedAt() ? 'Data terakhir diperbarui ' + copyTime(lastSyncedAt()!) + '. ' : ''}{serverReady ? 'Sedang offline. Catatan monitoring tetap bisa disimpan dan terkirim sendiri nanti; perubahan lain menunggu internet.' : 'Sedang offline. Perubahan belum bisa disimpan sampai internet tersambung.'}</span>
          </div>
        )}

        {/* Top Header */}
        <header ref={barRef} className="sticky top-0 z-20 no-print">
          <GlassOverlay className="h-14 px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="min-w-0">
              <div className="text-xs text-ink-muted hidden sm:block">
                {formatDateLong(getJakartaToday())} · Bogor
              </div>
              <div className="text-sm font-semibold text-forest lg:hidden truncate">PagiFarm OS</div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span role="status" title="Status permintaan terakhir. Jika gagal, periksa data sebelum mencoba lagi."
              className={clsx('inline-flex text-xs whitespace-nowrap font-medium px-1 sm:px-2 py-1 rounded-full border',
                !isOnline || sync.startsWith('Gagal') ? 'bg-amber-50 text-amber-900 border-amber-200'
                : sync==='Menyimpan'||sync==='Memuat' ? 'bg-canvas text-ink-secondary border-line'
                : 'bg-teal-50 text-teal-900 border-teal-200')}>
              {!isOnline?'Offline':uploading?'Mengunggah…':dataMode==='supabase'?sync:'Lokal'}
            </span>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Cari di seluruh aplikasi"
              aria-keyshortcuts="Control+K Meta+K"
              className="inline-flex items-center justify-center gap-2 rounded-input text-ink-secondary hover:bg-canvas min-h-[44px] min-w-[44px] lg:min-h-[36px] lg:min-w-[210px] lg:justify-start lg:border lg:border-line lg:bg-surface lg:px-3 text-xs"
            >
              <Search className="w-5 h-5 lg:w-4 lg:h-4" />
              <span className="hidden lg:inline flex-1 text-left">Cari apa saja</span>
              <kbd className="hidden lg:inline font-sans text-xs text-ink-muted">Ctrl K</kbd>
            </button>

            {quickActions.length > 0 && (
              <button
                type="button"
                onClick={() => setQuickAddOpen(true)}
                className="hidden lg:inline-flex items-center gap-1.5 bg-forest hover:bg-forest-hover text-on-brand text-xs font-medium px-3 py-1.5 rounded-input min-h-[36px]"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Aksi Cepat</span>
              </button>
            )}

            <PageGuideButton pageKey={guideKeyFor(location.pathname)} className="hidden lg:inline-flex" />

            <ThemeToggle className="hidden lg:inline-flex" />

            <button
              type="button"
              onClick={() => navigate('/notifikasi')}
              className="relative p-2 rounded-input text-ink-secondary hover:bg-canvas"
              aria-label="Notifikasi"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-status-danger text-white text-xs font-semibold flex items-center justify-center">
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
                <div className="text-xs text-ink-muted">{ROLE_LABELS[currentUser.role]}</div>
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
          <RouteLoadBoundary><Suspense fallback={<LoadingState label="Memuat halaman..." />}><Outlet key={visitNo} /></Suspense></RouteLoadBoundary>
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
              'flex flex-col items-center justify-center min-h-[48px] text-xs font-medium gap-0.5',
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
          className="flex flex-col items-center justify-center min-h-[48px] text-xs font-medium text-forest gap-0.5"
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
            'flex flex-col items-center justify-center min-h-[48px] text-xs font-medium gap-0.5',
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
                <div className="text-xs text-ink-secondary">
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
              <div className="flex items-center gap-2">
                <PageGuideButton pageKey={guideKeyFor(location.pathname)} className="flex-1 justify-center" />
                <span className="flex flex-1 items-center justify-between rounded-input border border-line bg-surface pl-2.5 text-xs font-medium text-ink">Terang / gelap <ThemeToggle /></span>
              </div>
            </div>
            <nav aria-label="Navigasi seluler" ref={node=>{if(node)node.scrollTop=mobileScroll.current;}} onScroll={e=>{mobileScroll.current=e.currentTarget.scrollTop;}} className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
              {visibleGroups.map((group) => (
                <div key={group.key}>
                  <div className="px-2 py-1 text-xs font-semibold tracking-wider text-ink-muted">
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
              {mine.some(m=>m.to==='/catatan')&&<WorkNav close={()=>setMobileMenuOpen(false)}/>}
            </nav>
          </div>
        </div>
      )}

      {searchOpen && <GlobalSearch onClose={() => setSearchOpen(false)} onVisit={(to) => { setSearchOpen(false); setVisitNo((n) => n + 1); navigate(to); }} />}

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
