import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useApp } from '@/app/providers/AppContext';
import { constantTimeEqual } from '@/utils/password';
import { Button, Card, Input } from '@/components/ui';

export const SetupOwnerPage: React.FC = () => {
  const { setupOwner } = useApp();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('owner');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!constantTimeEqual(password, confirmPassword)) {
      setError('Konfirmasi kata sandi tidak sama.');
      return;
    }
    setSubmitting(true);
    try {
      await setupOwner({ fullName, username, email, password });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyiapkan akun pemilik.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pf-auth min-h-screen bg-canvas flex flex-col items-center justify-center p-4">
      <Card className="w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="w-24 h-24 rounded-2xl bg-white ring-1 ring-line flex items-center justify-center overflow-hidden">
            <img src="/assets/pagifarm-logo.webp" className="w-full h-full object-contain" alt="Logo PagiFarm" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-forest">Siapkan Akun Pemilik</h1>
            <p className="text-xs text-ink-muted">
              Pengaturan pertama PagiFarm OS · Tidak ada kata sandi bawaan di dalam kode.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-input bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>
            Data mode lokal tersimpan di perangkat ini dan tidak aman terhadap orang yang memegang
            perangkat secara fisik. Gunakan kata sandi unik minimal 8 karakter.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <Input
            label="Nama lengkap pemilik"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Mis. Budi Santoso"
          />
          <Input
            label="Username login"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Mis. owner"
          />
          <Input
            label="Email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="pemilik@pagifarm.local"
          />
          <Input
            label="Kata sandi (minimal 8 karakter)"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Input
            label="Ulangi kata sandi"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          {error && (
            <div
              role="alert"
              className="rounded-input bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700"
            >
              {error}
            </div>
          )}

          <Button type="submit" disabled={submitting} className="w-full justify-center py-2.5">
            {submitting ? 'Menyimpan (PBKDF2)...' : 'Buat Akun Pemilik & Mulai'}
          </Button>
        </form>
      </Card>
    </div>
  );
};

export default SetupOwnerPage;
