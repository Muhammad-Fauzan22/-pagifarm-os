type BuildEnvironment = Record<string, string | undefined>;

/** Called before Vite can embed accidentally supplied server credentials. */
export function validateReleaseConfig(env: BuildEnvironment, isHostedRelease: boolean): void {
  const keys = Object.keys(env).filter(k => k.startsWith('VITE_') && /SERVICE_ROLE|SECRET|PRIVATE_KEY|PASSWORD|GEMINI_API_KEY/i.test(k) && env[k]);
  if (keys.length) throw new Error('Variabel server tidak boleh menggunakan awalan VITE_: ' + keys.join(', '));
  const mode = env.VITE_DATA_MODE;
  if (mode !== undefined && mode !== 'demo' && mode !== 'supabase') throw new Error('VITE_DATA_MODE harus demo atau supabase (huruf kecil).');
  if ((isHostedRelease || env.VITE_APP_ENV === 'production') && mode !== 'supabase') {
    throw new Error('Build hosting/produksi wajib menentukan VITE_DATA_MODE=supabase. Mode demo hanya untuk pengembangan lokal.');
  }
  if(env.VITE_APP_ENV==='staging'&&(mode!=='supabase'||env.VITE_SUPABASE_URL?.trim().replace(/\/$/,'')!=='https://zmojqmdkifpajdkwkvts.supabase.co'||!env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()))throw new Error('Build staging hanya boleh menggunakan proyek Supabase staging PagiFarm yang terverifikasi.');
  if(env.VITE_APP_ENV==='production'&&env.VITE_SUPABASE_URL?.trim().replace(/\/$/,'')!=='https://fecttvtxbvdzgwmdwrbk.supabase.co')throw new Error('Build produksi wajib menggunakan proyek Supabase PagiFarm OS yang terverifikasi.');
  if (mode !== 'supabase') return;
  const url = env.VITE_SUPABASE_URL?.trim();
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  // Permit explicitly unconfigured local development so the configuration screen can be tested.
  if (!url || !key) {
    if (isHostedRelease || env.VITE_APP_ENV === 'production') throw new Error('URL dan publishable key Supabase wajib dikonfigurasi.');
    return;
  }
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error('URL Supabase tidak valid.'); }
  if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') throw new Error('URL Supabase harus berupa origin tanpa path atau kredensial.');
  if (isHostedRelease || env.VITE_APP_ENV === 'production') {
    if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.supabase.co')) throw new Error('Target produksi harus HTTPS pada domain Supabase yang diizinkan CSP.');
  }
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return;
  try {
    const parts = key.split('.');
    if (parts.length === 3 && JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')).role === 'anon') return;
  } catch { /* Never echo key values in errors. */ }
  throw new Error('Gunakan publishable key atau legacy anon key, bukan kredensial server.');
}
