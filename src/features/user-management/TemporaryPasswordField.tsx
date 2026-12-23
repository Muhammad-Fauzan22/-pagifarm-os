import React, { useState } from 'react';
import { Copy, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { Button, Input } from '@/components/ui';

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export const TemporaryPasswordField: React.FC<Props> = ({ label, value, onChange }) => {
  const [visible, setVisible] = useState(false);
  const [notice, setNotice] = useState('');
  const generate = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(18));
    onChange('Aa1!' + btoa(String.fromCharCode(...bytes)));
    setVisible(true);
    setNotice('Sandi sementara dibuat. Salin dan bagikan secara privat sebelum menyimpan.');
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice('Sandi sementara disalin. Bagikan hanya kepada pemilik akun.');
    } catch {
      setVisible(true);
      setNotice('Clipboard tidak tersedia. Salin teks sandi secara manual.');
    }
  };

  return (
    <div className="space-y-2">
      <Input label={label} type={visible ? 'text' : 'password'} required minLength={8}
        autoComplete="new-password" value={value} onChange={e => { onChange(e.target.value); setNotice(''); }}
        placeholder="Minimal 8 karakter" />
      <div className="flex flex-wrap gap-1.5">
        <Button type="button" size="sm" variant="outline" onClick={generate}><RefreshCw className="w-3.5 h-3.5" /> Buat otomatis</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setVisible(v => !v)} aria-label={visible ? 'Sembunyikan sandi sementara' : 'Tampilkan sandi sementara'}>{visible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}{visible ? 'Sembunyikan' : 'Lihat'}</Button>
        <Button type="button" size="sm" variant="outline" disabled={!value} onClick={copy}><Copy className="w-3.5 h-3.5" /> Salin</Button>
      </div>
      <p className="text-xs text-ink-secondary" role="status">{notice || 'Sandi ini hanya dapat dilihat sebelum disimpan. Pengguna wajib menggantinya setelah masuk.'}</p>
    </div>
  );
};
