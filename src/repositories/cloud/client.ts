import {readSync,setSync} from './syncState';
import { CURRENT_RELEASE } from '@/domain/appRelease';
import { checkForUpdate } from '@/features/updates/updateClient';
import { trackCriticalWork } from '@/features/updates/criticalWork';
import { appEnv } from '@/lib/env';
import { getSupabaseClient } from '@/lib/supabase';
import { db } from '@/repositories/local/db';
import type { StaffProfile } from '@/types/entities';
import { buildFieldCopy, copyUsable, readCopy, removeCopy, touchCopy, writeCopy } from './fieldCopy';

export const isCloud = appEnv.dataMode === 'supabase';
type CloudResponse = { user: StaffProfile; data?: Record<string, unknown[]>; version: number; snapshotAt?: string; result?: unknown; error?: string };
let version = -1;
let snapshotAt: string | undefined;
let identity: string | undefined;
let generation = 0;
const SIGNOUT_PENDING = 'pagifarm_cloud_signout_pending';
function isSignoutPending() { try { return sessionStorage.getItem(SIGNOUT_PENDING) === '1'; } catch { return false; } }
function setSignoutPending(pending: boolean) { try { if (pending) sessionStorage.setItem(SIGNOUT_PENDING,'1'); else sessionStorage.removeItem(SIGNOUT_PENDING); } catch { /* restricted storage */ } }
let syncedAt: string | null = null;
/** Kapan data yang sedang tampil terakhir cocok dengan server. */
export const lastSyncedAt = () => syncedAt;
let sequence = Promise.resolve();
let userListener: ((u: StaffProfile | null) => void) | undefined;
/** Server sudah menjawab dan menolak. Kesalahan lain berarti hasilnya belum diketahui. */
export class ServerRejected extends Error { constructor(message: string, readonly status: number) { super(message); } }
const sessionChanged = () => new Error('Sesi berubah. Silakan masuk kembali atau ulangi setelah data akun dimuat.');

export function onCloudUser(listener: (u: StaffProfile | null) => void) {
  userListener = listener;
  return () => { if (userListener === listener) userListener = undefined; };
}
export function cloudClient() {
  const c = getSupabaseClient();
  if (!c) throw new Error('Layanan database belum dikonfigurasi.');
  return c;
}
function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const result = sequence.then(work);
  sequence = result.then(() => undefined, () => undefined);
  return result;
}
function invalidate() {
  generation++;
  setSync('Memuat');
  identity = undefined;
  syncedAt = null;
  version = -1;
  snapshotAt = undefined;
  userListener?.(null);
}
/** Akun pada sesi yang tersimpan. Dibaca langsung karena SDK menunggu server bila tokennya perlu diperbarui. */
function storedSessionUser(): string | null {
  try {
    const raw = localStorage.getItem('sb-' + new URL(appEnv.supabaseUrl).hostname.split('.')[0] + '-auth-token');
    const id = raw ? JSON.parse(raw)?.user?.id : null;
    return typeof id === 'string' ? id : null;
  } catch { return null; }
}
/**
 * Memuat salinan data kebun ke memori ketika server belum bisa dihubungi. Null bila tidak ada salinan yang boleh dibuka.
 * Menyimpan tetap lewat server, jadi hak akses tetap diperiksa di sana.
 */
export async function openFieldCopy(): Promise<{ user: StaffProfile; at: string } | null> {
  if (isSignoutPending()) return null;
  const started = generation, copy = await readCopy(), user = storedSessionUser();
  if (!copy || started !== generation || (identity !== undefined && identity !== user)) return null;
  if (!copyUsable(copy, user)) { await removeCopy(); return null; }
  if (version === -1) await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) { await t.clear(); const rows = copy.data[t.name]; if (rows?.length) await t.bulkPut(rows); }
  });
  if (started !== generation || storedSessionUser() !== copy.user) { await clearTables(); return null; }
  identity = copy.user;
  return { user: copy.profile, at: copy.at };
}
async function clearTables() {
  await removeCopy();
  await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear(); });
}
async function invalidateAndClear() {
  invalidate();
  await clearTables();
}

/** SDK events may run with an auth lock held. Never await SDK calls inside this callback. */
export function observeCloudAuth() {
  const { data: { subscription } } = cloudClient().auth.onAuthStateChange((event, session) => {
    // Saat jaringan putus SDK melaporkan sesi awal kosong walau sesinya masih tersimpan. Itu bukan keluar akun.
    if (event === 'INITIAL_SESSION' && !session && identity !== undefined && storedSessionUser() === identity) return;
    if (event === 'SIGNED_OUT' || (identity !== undefined && session?.user.id !== identity)) {
      invalidate(); // immediately hide the old session and reject pending responses
      void enqueue(clearTables).catch(() => undefined);
    }
  });
  return () => subscription.unsubscribe();
}

async function request(command: string, args: unknown[] = []): Promise<CloudResponse> {
  if (isSignoutPending()) throw new Error('Silakan masuk kembali.');
  if (!navigator.onLine) throw new Error('Koneksi internet diperlukan untuk menyimpan data bersama. Coba kembali saat online.');
  const beforeAuth = generation;
  const { data: auth, error: authError } = await cloudClient().auth.getSession();
  if (beforeAuth !== generation) throw sessionChanged();
  // Sinyal putus saat sesi perlu diperbarui bukan berarti sesi habis, jadi data yang sedang tampil dipertahankan.
  if (!auth.session && authError?.name === 'AuthRetryableFetchError') throw new Error('Layanan belum dapat dihubungi. Coba lagi saat internet stabil.');
  if (!auth.session) { await invalidateAndClear(); throw new Error('Sesi habis. Silakan masuk kembali.'); }
  const userId = auth.session.user.id;
  if (identity !== userId) {
    invalidate();
    const resetGeneration = generation;
    await clearTables();
    if (resetGeneration !== generation) throw sessionChanged();
    identity = userId;
    // Never replay an old account's mutation under a new account.
    if (command !== 'snapshot') throw sessionChanged();
  }
  const requestGeneration = generation;
  const assertCurrent = () => {
    if (generation !== requestGeneration || identity !== userId) throw sessionChanged();
  };
  const response = await fetch(appEnv.supabaseUrl + '/functions/v1/pagifarm-api', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', apikey: appEnv.supabasePublishableKey, Authorization: 'Bearer ' + auth.session.access_token },
    body: JSON.stringify({ command, args, version, snapshotAt, clientVersion: CURRENT_RELEASE.version }),
  });
  const payload: CloudResponse = await response.json().catch(() => ({ error: 'Layanan belum dapat dihubungi.' }));
  assertCurrent();
  if (response.status === 401 || (response.status === 403 && command === 'snapshot')) {
    await invalidateAndClear();
  }
  if (response.status === 426) void checkForUpdate(true);
  if (!response.ok) throw new ServerRejected(payload.error || 'Permintaan gagal. Silakan coba lagi.', response.status);
  if (payload.user?.id !== userId || !payload.user.isActive || !Number.isSafeInteger(payload.version) ||
      (version === -1 && !payload.data)) {
    await invalidateAndClear();
    throw new Error('Respons sesi tidak valid. Silakan masuk kembali.');
  }
  if (payload.data) {
    const snapshot = payload.data;
    await db.transaction('rw', db.tables, async () => {
      for (const t of db.tables) {
        assertCurrent();
        await t.clear();
        const rows = snapshot[t.name];
        if (rows?.length) await t.bulkPut(rows);
      }
      assertCurrent();
    });
  }
  assertCurrent();
  version = payload.version;
  snapshotAt = payload.snapshotAt ?? snapshotAt;
  if(readSync()==='Memuat')setSync('Terhubung');
  syncedAt = new Date().toISOString();
  if (payload.data) await writeCopy(buildFieldCopy(payload.user, payload.data as Record<string, unknown[]>, syncedAt));
  else await touchCopy(userId, syncedAt);
  if (generation !== requestGeneration) { await removeCopy(); throw sessionChanged(); }
  userListener?.(payload.user);
  return payload;
}

export async function cloudRefresh(): Promise<StaffProfile> {
  const requestedGeneration = generation;
  return enqueue(async () => {
    if (requestedGeneration !== generation) throw sessionChanged();
    try {
      const data=await request('snapshot');
      if(readSync()!=='Gagal simpan')setSync('Terhubung');
      return data.user;
    }catch(e){
      if(generation===requestedGeneration && readSync()!=='Gagal simpan')setSync('Gagal muat');
      throw e;
    }
  });
}
/** Server menjawab tetapi menolak isinya, misalnya tanggal ganda. Formulir sudah menjelaskan alasannya, jadi bukan gangguan koneksi. */
const refused=(e:unknown)=>e instanceof ServerRejected&&[400,409,422].includes(e.status);
export async function cloudCommand<T>(command: string, args: unknown[]): Promise<T> {
  const requestedGeneration = generation;
  return trackCriticalWork(() => enqueue(async () => {
    if (requestedGeneration !== generation) throw sessionChanged();
    const reading=['cmsPrepareImage','cmsRead','cmsHistory'].includes(command);
    setSync(reading?'Memuat':'Menyimpan');
    try {
      // Dibuka dari salinan: muat data server dulu, karena server memerlukan versi yang benar sebelum menyimpan.
      if(version===-1&&identity!==undefined){await request('snapshot');if(requestedGeneration!==generation)throw sessionChanged();}
      const data=await request(command,args);
      setSync(reading?'Terhubung':'Tersimpan');
      return data.result as T;
    }
    catch (e) {
      if(generation===requestedGeneration)setSync(refused(e)?'Terhubung':reading?'Gagal muat':'Gagal simpan');
      if (e instanceof Error && e.message.includes('Data telah berubah') && generation === requestedGeneration) await request('snapshot').catch(() => undefined);
      throw e;
    }
  }));
}
export async function cloudLogin(email: string, password: string) {
  invalidate();
  return enqueue(async () => {
    await clearTables();
    const { error } = await cloudClient().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) throw new Error('Email atau kata sandi tidak sesuai, atau akun belum aktif.');
    setSignoutPending(false);
    try { return (await request('snapshot')).user; }
    catch (e) {
      await invalidateAndClear();
      await cloudClient().auth.signOut({ scope: 'local' });
      throw e;
    }
  });
}
export async function cloudLogout() {
  setSignoutPending(true);
  invalidate();
  return enqueue(async () => {
    try {
      const { error } = await cloudClient().auth.signOut({ scope: 'local' });
      if (error) throw new Error('Sesi server belum dapat diakhiri. Akses tab ini dikunci; masuk kembali dan keluar saat koneksi tersedia.');
    } finally { await clearTables(); }
  });
}
