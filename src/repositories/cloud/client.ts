import { appEnv } from '@/lib/env';
import { getSupabaseClient } from '@/lib/supabase';
import { db } from '@/repositories/local/db';
import type { StaffProfile } from '@/types/entities';

export const isCloud = appEnv.dataMode === 'supabase';
type CloudResponse = { user: StaffProfile; data?: Record<string, unknown[]>; version: number; result?: unknown; error?: string };
let version = -1;
let sequence = Promise.resolve();
let userListener: ((u: StaffProfile | null) => void) | undefined;
export function onCloudUser(listener: (u: StaffProfile | null) => void) {
  userListener = listener;
  return () => { if (userListener === listener) userListener = undefined; };
}
export function cloudClient() {
  const c = getSupabaseClient();
  if (!c) throw new Error('Layanan database belum dikonfigurasi.');
  return c;
}
export async function clearCloudCache() {
  version = -1;
  await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear(); });
}
async function request(command: string, args: unknown[] = []): Promise<CloudResponse> {
  if (!navigator.onLine) throw new Error('Koneksi internet diperlukan untuk menyimpan data bersama. Coba kembali saat online.');
  const { data: auth } = await cloudClient().auth.getSession();
  if (!auth.session) throw new Error('Sesi habis. Silakan masuk kembali.');
  const response = await fetch(appEnv.supabaseUrl + '/functions/v1/pagifarm-api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: appEnv.supabasePublishableKey, Authorization: 'Bearer ' + auth.session.access_token },
    body: JSON.stringify({ command, args, version }),
  });
  const payload: CloudResponse = await response.json().catch(() => ({ error: 'Layanan belum dapat dihubungi.' }));
  if (response.status === 401 || response.status === 403 && command === 'snapshot') {
    await clearCloudCache();
    userListener?.(null);
  }
  if (!response.ok) throw new Error(payload.error || 'Permintaan gagal. Silakan coba lagi.');
  if (payload.data) {
    const snapshot = payload.data;
    await db.transaction('rw', db.tables, async () => {
      for (const t of db.tables) {
        await t.clear();
        const rows = snapshot[t.name];
        if (rows?.length) await t.bulkPut(rows);
      }
    });
  }
  version = payload.version;
  userListener?.(payload.user);
  return payload;
}
function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const result = sequence.then(work);
  sequence = result.then(() => undefined, () => undefined);
  return result;
}
export async function cloudRefresh(): Promise<StaffProfile> {
  return enqueue(async () => (await request('snapshot')).user);
}
export async function cloudCommand<T>(command: string, args: unknown[]): Promise<T> {
  return enqueue(async () => {
    try { return (await request(command, args)).result as T; }
    catch (e) {
      if (e instanceof Error && e.message.includes('Data telah berubah')) await request('snapshot').catch(() => undefined);
      throw e;
    }
  });
}
export async function cloudLogin(email: string, password: string) {
  const { error } = await cloudClient().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error) throw new Error('Email atau kata sandi tidak sesuai, atau akun belum aktif.');
  try { return await cloudRefresh(); }
  catch (e) { await cloudClient().auth.signOut({ scope: 'local' }); throw e; }
}
export async function cloudLogout() {
  await enqueue(async () => {
    await cloudClient().auth.signOut({ scope: 'local' });
    await clearCloudCache();
  });
}
