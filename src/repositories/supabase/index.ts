import { appEnv } from '@/lib/env';
import { getSupabaseClient } from '@/lib/supabase';

export interface SupabaseStatus {
  mode: 'demo' | 'supabase';
  configured: boolean;
  ready: boolean;
  message: string;
}

/**
 * Memeriksa status konfigurasi backend produksi Supabase tanpa pernah
 * jatuh diam-diam (silent fallback) ke mode demo.
 */
export function getSupabaseProductionStatus(): SupabaseStatus {
  if (appEnv.dataMode !== 'supabase') {
    return {
      mode: 'demo',
      configured: appEnv.isSupabaseConfigured,
      ready: false,
      message: 'Aplikasi berjalan pada Mode Demo — Data Simulasi (penyimpanan lokal IndexedDB).',
    };
  }

  if (!appEnv.isSupabaseConfigured) {
    return {
      mode: 'supabase',
      configured: false,
      ready: false,
      message:
        'Mode Produksi aktif, namun VITE_SUPABASE_URL atau VITE_SUPABASE_PUBLISHABLE_KEY belum dikonfigurasi.',
    };
  }

  const client = getSupabaseClient();
  return {
    mode: 'supabase',
    configured: true,
    ready: Boolean(client),
    message: client
      ? 'Klien Supabase siap digunakan. Pastikan migrasi dan kebijakan RLS telah diterapkan.'
      : 'Gagal menginisialisasi klien Supabase.',
  };
}
