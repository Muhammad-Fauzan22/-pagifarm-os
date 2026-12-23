import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { appEnv } from './env';

let client: SupabaseClient | null = null;

/**
 * Mengembalikan klien Supabase hanya jika mode produksi dan kredensial publik tersedia.
 * Tidak pernah menyertakan service-role key di bundle browser.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!appEnv.isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(appEnv.supabaseUrl, appEnv.supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}
