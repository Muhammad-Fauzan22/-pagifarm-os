import React, { useState, useSyncExternalStore } from 'react';
import { Download, CheckCircle2, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui';
import { detectInstallPlatform, getInstallSnapshot, installGuidance, requestInstall, subscribeInstall } from './install';

export const InstallAppButton: React.FC = () => {
  const { installed } = useSyncExternalStore(subscribeInstall, getInstallSnapshot);
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const platform = detectInstallPlatform(navigator.userAgent, navigator.maxTouchPoints);

  async function handleInstall() {
    setBusy(true);
    setStatus('');
    try {
      const result = await requestInstall();
      if (result === 'accepted') {
        setExpanded(false);
        setStatus('Permintaan instalasi diterima. Selesaikan proses pada perangkat Anda.');
      } else {
        setExpanded(true);
        if (result === 'dismissed') setStatus('Instalasi dibatalkan. Anda dapat mencoba lagi melalui menu browser.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      {installed ? (
        <div className="flex items-center gap-2 text-sm text-forest" role="status">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> Aplikasi sudah terpasang
        </div>
      ) : (
        <Button type="button" variant="outline" className="w-full justify-center" disabled={busy} onClick={handleInstall} aria-expanded={expanded}>
          <Download className="w-4 h-4" /> {busy ? 'Membuka instalasi…' : 'Instal Aplikasi'}
        </Button>
      )}
      {status && !installed && <p role="status" className="text-xs text-ink-secondary">{status}</p>}
      {expanded && !installed && (
        <div className="rounded-input border border-line bg-canvas p-3 text-xs text-ink-secondary space-y-2" aria-live="polite">
          <div className="flex items-center gap-2 font-semibold text-ink"><Smartphone className="w-4 h-4 shrink-0" /> Instal melalui browser</div>
          <p>{installGuidance(platform)}</p>
          <p>Jika membuka dari WhatsApp atau aplikasi lain, buka tautan ini di Safari atau Chrome terlebih dahulu.</p>
        </div>
      )}
    </div>
  );
};
