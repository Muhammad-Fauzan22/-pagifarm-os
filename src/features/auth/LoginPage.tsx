import { SLOGAN } from '@/domain/brand';
import { CURRENT_RELEASE } from '@/domain/appRelease';
import { appEnv } from '@/lib/env';
import React, { useState } from 'react';
import { Eye, EyeOff, Lock, User } from 'lucide-react';
import { useApp } from '@/app/providers/AppContext';
import { Button, Card } from '@/components/ui';
import { InstallAppButton } from '@/features/installation/InstallAppButton';

export const LoginPage: React.FC = () => {
  const { login, dataMode } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk. Periksa kembali akun Anda.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pf-auth min-h-screen bg-canvas flex flex-col items-center justify-center p-4">
      <Card className="w-full max-w-md space-y-6 pf-auth-card">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="w-24 h-24 rounded-2xl bg-white ring-1 ring-line flex items-center justify-center overflow-hidden">
            <img src="/assets/pagifarm-logo.webp" className="w-full h-full object-contain" alt="Logo PagiFarm" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-forest">PagiFarm OS{appEnv.appEnv==='staging'?' — STAGING':''}</h1>
            <p lang="en" className="text-sm italic text-forest">{SLOGAN}</p>
            <p className="mt-1 text-xs text-ink-muted">
              Sistem Manajemen Kebun Hidroponik Terintegrasi · Bogor
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-username" className="block text-xs font-medium text-ink-secondary">
              {dataMode === 'supabase' ? 'Email akun' : 'Username atau Email'}
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-ink-muted absolute left-3 top-3 pointer-events-none" />
              <input
                id="login-username"
                name="username"
                type={dataMode === "supabase" ? "email" : "text"}
                autoComplete="username"
                autoFocus
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={dataMode === "supabase" ? "nama@email.com" : "Masukkan username Anda"}
                className="w-full rounded-input border border-line bg-surface pl-9 pr-3 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-password" className="block text-xs font-medium text-ink-secondary">
              Kata Sandi
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-ink-muted absolute left-3 top-3 pointer-events-none" />
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                className="w-full rounded-input border border-line bg-surface pl-9 pr-10 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-forest/30 focus:border-forest"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                className="absolute right-2.5 top-2.5 p-0.5 text-ink-muted hover:text-ink"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-input bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700"
            >
              {error}
            </div>
          )}

          <Button type="submit" disabled={submitting} className="w-full justify-center py-2.5">
            {submitting ? 'Memeriksa akun...' : 'Masuk ke PagiFarm OS'}
          </Button>
        </form>

        <InstallAppButton />

        <div className="border-t border-line pt-4 text-center space-y-1">
          <p className="text-xs text-ink-muted">
            Gunakan username dan kata sandi pribadi Anda. Lupa kata sandi? Hubungi{' '}
            <strong className="text-ink-secondary">Pemilik (Owner)</strong> untuk reset sandi.
          </p>
          <p className="text-xs text-ink-muted">Dikembangkan oleh Verkanta Digital · v{CURRENT_RELEASE.version}</p>
        </div>
      </Card>
    </div>
  );
};

export default LoginPage;
