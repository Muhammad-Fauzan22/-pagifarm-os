import { releaseDevice } from '@/features/notifications/phonePush';
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { appEnv } from '@/lib/env';
import { assertLocalModeOnly } from '@/lib/modeGuard';
import {
  authenticateUser,
  changeOwnPasswordTx,
  ensureDemoDataSeeded,
  hasOwnerWithPassword,
  resetDemoDatabase,
  revokeSessionToken,
  setupInitialOwnerTx,
  validateSessionToken,
  writeAuditLog,
} from '@/repositories/local/store';
import { cloudClient, cloudLogin, cloudLogout, cloudRefresh, cloudCommand, onCloudUser, observeCloudAuth, openFieldCopy, ServerRejected } from '@/repositories/cloud/client';
import { db } from '@/repositories/local/db';
import { hasPermission, type Permission } from '@/domain/policies';
import { FIELD_PERMISSIONS } from '@/repositories/cloud/fieldCopy';
import type { DataMode, StaffProfile } from '@/types/entities';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface AppContextValue {
  dataMode: DataMode;
  isReady: boolean;
  isOnline: boolean;
  isAuthenticated: boolean;
  /** Terisi bila yang terbuka hanya salinan data kebun di perangkat, beserta waktu salinannya. */
  fieldCopyAt?: string | null;
  needsOwnerSetup: boolean;
  currentUser: StaffProfile;
  setupOwner: (input: {
    fullName: string;
    username: string;
    email: string;
    password: string;
  }) => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  changeOwnPassword: (oldPassword: string, newPassword: string) => Promise<void>;
  can: (permission: Permission) => boolean;
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void;
  resetDemo: () => Promise<void>;
  todayVersion: number;
  refreshDemo: () => void;
}

const SESSION_TOKEN_KEY = 'pagifarm_session_token';

const EMPTY_USER: StaffProfile = {
  id: 'guest',
  fullName: 'Belum Masuk',
  email: '',
  role: 'OPERATOR',
  isActive: false,
  createdAt: '',
  updatedAt: '',
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isReady, setIsReady] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [currentUser, setCurrentUser] = useState<StaffProfile>(EMPTY_USER);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [needsOwnerSetup, setNeedsOwnerSetup] = useState(false);
  const [fieldCopyAt, setFieldCopyAt] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [todayVersion, setTodayVersion] = useState(0);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      if (appEnv.dataMode === 'demo') {
        // Purge legacy insecure userId key if present
        localStorage.removeItem('pagifarm_session_user_id');
        localStorage.removeItem('pagifarm_demo_role');

        await ensureDemoDataSeeded();
        await (await import('@/data/demo/currentFormat')).upgradeDemoRows().catch(() => { /* Data contoh lama tetap bisa dipakai. */ });
        const hasOwner = await hasOwnerWithPassword();
        if (!hasOwner) {
          localStorage.removeItem(SESSION_TOKEN_KEY);
          if (active) {
            setNeedsOwnerSetup(true);
            setIsAuthenticated(false);
            setIsReady(true);
          }
          return;
        }

        const savedToken = localStorage.getItem(SESSION_TOKEN_KEY);
        const validUser = await validateSessionToken(savedToken);
        if (validUser && active) {
          setCurrentUser(validUser);
          setIsAuthenticated(true);
        } else if (!validUser) {
          localStorage.removeItem(SESSION_TOKEN_KEY);
        }
      }
      if (appEnv.dataMode === 'supabase' && appEnv.isSupabaseConfigured) {
        const copy = await openFieldCopy().catch(() => null);
        const showCopy = () => { if (copy && active) { setCurrentUser(copy.user); setFieldCopyAt(copy.at); setIsAuthenticated(true); setIsReady(true); } };
        if (!navigator.onLine) showCopy();
        else {
          // Sinyal lemah bisa membuat server lama menjawab, jadi salinan ditampilkan dulu dan disegarkan sesudahnya.
          const slow = copy ? setTimeout(showCopy, 5000) : undefined;
          try {
            const { data, error } = await cloudClient().auth.getSession();
            if (data.session) {
              const user = await cloudRefresh();
              if (active) { setCurrentUser(user); setFieldCopyAt(null); setIsAuthenticated(true); }
            } else if (error?.name === 'AuthRetryableFetchError') showCopy();
          } catch (e) {
            // Penolakan server tetap menuju layar masuk. Hanya gangguan jaringan atau server yang membuka salinan.
            if (!(e instanceof ServerRejected) || e.status >= 500) { if (await openFieldCopy().catch(() => null)) showCopy(); }
          } finally { clearTimeout(slow); }
        }
      }
      if (active) setIsReady(true);
    }
    const unsub = onCloudUser(user => {
      if (!active) return;
      setCurrentUser(user ?? EMPTY_USER);
      setFieldCopyAt(null);
      setIsAuthenticated(Boolean(user));
    });
    const stopAuth = appEnv.dataMode === 'supabase' && appEnv.isSupabaseConfigured ? observeCloudAuth() : undefined;
    init().catch(() => { if (active) setIsReady(true); });
    return () => {
      active = false;
      unsub();
      stopAuth?.();
    };
  }, []);

  const notify = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = String(Date.now() + Math.random());
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const setupOwner = useCallback(
    async (input: { fullName: string; username: string; email: string; password: string }) => {
      assertLocalModeOnly(appEnv.dataMode);
      const { user, sessionToken } = await setupInitialOwnerTx(input);
      localStorage.setItem(SESSION_TOKEN_KEY, sessionToken);
      setCurrentUser(user);
      setNeedsOwnerSetup(false);
      setIsAuthenticated(true);
      notify(`Akun pemilik "${user.username}" berhasil dibuat.`);
    },
    [notify]
  );

  const login = useCallback(
    async (username: string, password: string) => {
      if (appEnv.dataMode === 'supabase') {
        const user = await cloudLogin(username, password);
        setCurrentUser(user); setIsAuthenticated(true);
        notify('Selamat datang, ' + user.fullName + '.');
        return;
      }
      assertLocalModeOnly(appEnv.dataMode);
      const { user, sessionToken } = await authenticateUser(username, password);
      localStorage.setItem(SESSION_TOKEN_KEY, sessionToken);
      setCurrentUser(user);
      setIsAuthenticated(true);
      notify(`Selamat datang, ${user.fullName}.`);
    },
    [notify]
  );

  const logout = useCallback(async () => {
    if (appEnv.dataMode === 'supabase') {
      try { await releaseDevice(); await cloudLogout(); }
      catch (error) { notify(error instanceof Error ? error.message : 'Gagal mengakhiri sesi.', 'error'); }
      setCurrentUser(EMPTY_USER); setIsAuthenticated(false); return;
    }
    assertLocalModeOnly(appEnv.dataMode);
      const token = localStorage.getItem(SESSION_TOKEN_KEY);
    if (isAuthenticated && currentUser.id !== 'guest') {
      await writeAuditLog(
        currentUser,
        'USER_LOGOUT',
        'staff_profiles',
        currentUser.id,
        `Keluar dari aplikasi: ${currentUser.username ?? currentUser.email}.`
      );
    }
    await revokeSessionToken(token);
    localStorage.removeItem(SESSION_TOKEN_KEY);
    setCurrentUser(EMPTY_USER);
    setIsAuthenticated(false);
    notify('Anda telah keluar dari akun.', 'info');
  }, [isAuthenticated, currentUser, notify]);

  const changeOwnPassword = useCallback(
    async (oldPassword: string, newPassword: string) => {
      if (!isAuthenticated || currentUser.id === 'guest') {
        throw new Error('Silakan masuk terlebih dahulu.');
      }
      if (appEnv.dataMode === 'supabase') {
        await cloudCommand('changePassword', [oldPassword, newPassword]);
        notify('Kata sandi berhasil diperbarui.');
        return;
      }
      assertLocalModeOnly(appEnv.dataMode);
      await changeOwnPasswordTx(currentUser.id, oldPassword, newPassword);
      const updated = await db.staff.get(currentUser.id);
      if (updated) setCurrentUser(updated);
      notify('Kata sandi Anda berhasil diperbarui.');
    },
    [isAuthenticated, currentUser.id, notify]
  );

  const can = useCallback(
    (permission: Permission) => {
      if (!isAuthenticated || currentUser.mustChangePassword) return false;
      if (fieldCopyAt && !FIELD_PERMISSIONS.has(permission)) return false;
      return hasPermission(
        currentUser.role,
        permission,
        Boolean(currentUser.financeDelegated),
        currentUser.permissionOverrides
      );
    },
    [isAuthenticated, fieldCopyAt, currentUser.role, currentUser.financeDelegated, currentUser.permissionOverrides, currentUser.mustChangePassword]
  );

  useEffect(() => {
    if (appEnv.dataMode !== 'supabase' || !isAuthenticated) return;
    const refresh = () => { if (navigator.onLine && document.visibilityState === 'visible') void cloudRefresh().catch(() => undefined); };
    const timer = window.setInterval(refresh, 120000);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh); };
  }, [isAuthenticated]);
  const resetDemo = useCallback(async () => {
    assertLocalModeOnly(appEnv.dataMode);
      await resetDemoDatabase();
    localStorage.removeItem(SESSION_TOKEN_KEY);
    setCurrentUser(EMPTY_USER);
    setIsAuthenticated(false);
    setNeedsOwnerSetup(true);
    setTodayVersion((v) => v + 1);
    notify('Data lokal direset. Silakan siapkan akun pemilik baru.', 'info');
  }, [notify]);

  const refreshDemo = useCallback(() => setTodayVersion((v) => v + 1), []);

  return (
    <AppContext.Provider
      value={{
        dataMode: appEnv.dataMode,
        isReady,
        isOnline,
        isAuthenticated,
        fieldCopyAt,
        needsOwnerSetup,
        currentUser,
        setupOwner,
        login,
        logout,
        changeOwnPassword,
        can,
        notify,
        resetDemo,
        todayVersion,
        refreshDemo,
      }}
    >
      {children}
      <div
        className="fixed bottom-24 lg:bottom-5 left-4 right-4 sm:left-auto z-50 flex flex-col gap-2 sm:max-w-sm sm:w-full pointer-events-none"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto px-4 py-3 rounded-input shadow-md text-sm font-medium border ${
              t.tone === 'error'
                ? 'bg-red-50 text-status-danger border-red-200'
                : t.tone === 'info'
                ? 'bg-sky-50 text-status-info border-sky-200'
                : 'bg-forest text-white border-forest-hover'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus digunakan di dalam AppProvider.');
  return ctx;
}
