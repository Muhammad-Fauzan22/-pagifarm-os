import React, { useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { useApp } from '@/app/providers/AppContext';
import { constantTimeEqual } from '@/utils/password';
import { Button, Card, Input } from '@/components/ui';

interface AccountSecurityModalProps {
  open: boolean;
  onClose: () => void;
  forceChange?: boolean;
}

export const AccountSecurityModal: React.FC<AccountSecurityModalProps> = ({
  open,
  onClose,
  forceChange = false,
}) => {
  const { currentUser, changeOwnPassword } = useApp();
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!constantTimeEqual(newPassword, confirmPassword)) {
      setError('Konfirmasi kata sandi baru tidak sama.');
      return;
    }
    setSaving(true);
    try {
      await changeOwnPassword(oldPassword, newPassword);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-title"
    >
      <Card className="w-full max-w-md space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-input bg-forest-surface text-forest flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 id="change-password-title" className="text-base font-semibold text-ink">
                Ganti Kata Sandi
              </h2>
              <p className="text-xs text-ink-muted">
                Akun: <strong className="text-ink">{currentUser.username ?? currentUser.email}</strong>
              </p>
            </div>
          </div>
          {!forceChange && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog"
              className="p-1 rounded-input text-ink-muted hover:bg-canvas hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {forceChange && (
          <div className="rounded-input bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
            Demi keamanan, silakan ganti kata sandi sementara Anda sebelum melanjutkan penggunaan aplikasi.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <Input
            label="Kata sandi lama"
            type="password"
            autoComplete="current-password"
            required
            value={oldPassword}
            onChange={(e) => setOldPassword(e.target.value)}
          />
          <Input
            label="Kata sandi baru (minimal 8 karakter)"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <Input
            label="Ulangi kata sandi baru"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          {error && (
            <div className="rounded-input bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <Button type="submit" disabled={saving} className="flex-1 justify-center">
              {saving ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
            </Button>
            {!forceChange && (
              <Button type="button" variant="outline" onClick={onClose}>
                Batal
              </Button>
            )}
          </div>
        </form>
      </Card>
    </div>
  );
};

export default AccountSecurityModal;
