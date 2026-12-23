import type { DataMode } from '@/types/entities';

interface AppEnv {
  appName: string;
  appEnv: string;
  dataMode: DataMode;
  supabaseUrl: string;
  supabasePublishableKey: string;
  enableAi: boolean;
  isSupabaseConfigured: boolean;
}

const rawMode = import.meta.env.VITE_DATA_MODE ?? 'demo';
if (rawMode !== 'demo' && rawMode !== 'supabase') throw new Error('VITE_DATA_MODE tidak valid.');
const dataMode: DataMode = rawMode === 'supabase' ? 'supabase' : 'demo';
const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabasePublishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();

export const appEnv: AppEnv = {
  appName: import.meta.env.VITE_APP_NAME || 'PagiFarm OS',
  appEnv: import.meta.env.VITE_APP_ENV || 'development',
  dataMode,
  supabaseUrl,
  supabasePublishableKey,
  enableAi: (import.meta.env.VITE_ENABLE_AI ?? 'false').toLowerCase() === 'true',
  isSupabaseConfigured: Boolean(supabaseUrl && supabasePublishableKey),
};
