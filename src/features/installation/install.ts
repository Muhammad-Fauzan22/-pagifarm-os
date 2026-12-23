export interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type InstallPlatform = 'ios' | 'android' | 'desktop';
export function detectInstallPlatform(userAgent: string, touchPoints = 0): InstallPlatform {
  if (/iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && touchPoints > 1)) return 'ios';
  if (/Android/i.test(userAgent)) return 'android';
  return 'desktop';
}
export function installGuidance(platform: InstallPlatform): string {
  switch (platform) {
    case 'ios': return 'Buka PagiFarm OS di Safari. Ketuk Bagikan (ikon kotak dengan panah ke atas), pilih Tambah ke Layar Utama, aktifkan “Buka sebagai App Web” bila tersedia, lalu ketuk Tambah. Jika opsi tidak terlihat, gulir menu Bagikan atau pilih Edit Tindakan.';
    case 'android': return 'Buka PagiFarm OS di Chrome. Ketuk menu titik tiga, pilih Instal aplikasi atau Tambahkan ke layar utama, lalu konfirmasi Instal. Jika opsi belum tersedia, muat ulang halaman dan coba lagi.';
    default: return 'Di Chrome atau Edge, gunakan ikon instal di bilah alamat atau menu browser (Instal halaman sebagai aplikasi / Apps). Jika tidak tersedia, buka situs langsung di browser yang mendukung instalasi.';
  }
}

type Snapshot = { prompt: InstallPromptEvent | null; installed: boolean };
let snapshot: Snapshot = { prompt: null, installed: false };
const subscribers = new Set<() => void>();
let initialized = false;
const emit = (next: Snapshot) => {
  snapshot = next;
  subscribers.forEach(fn => fn());
};
export const subscribeInstall = (fn: () => void) => {
  subscribers.add(fn);
  return () => { subscribers.delete(fn); };
};
export const getInstallSnapshot = () => snapshot;

export function initInstallPrompt() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  const standalone = window.matchMedia('(display-mode: standalone)');
  const isInstalled = () => standalone.matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  emit({ prompt: null, installed: isInstalled() });
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    emit({ prompt: event as InstallPromptEvent, installed: isInstalled() });
  });
  window.addEventListener('appinstalled', () => emit({ prompt: null, installed: true }));
  standalone.addEventListener?.('change', () => {
    emit({ prompt: isInstalled() ? null : snapshot.prompt, installed: isInstalled() });
  });
}

export async function requestInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const prompt = snapshot.prompt;
  if (!prompt) return 'unavailable';
  emit({ ...snapshot, prompt: null });
  try {
    await prompt.prompt();
    return (await prompt.userChoice).outcome;
  } catch {
    return 'unavailable';
  }
}
