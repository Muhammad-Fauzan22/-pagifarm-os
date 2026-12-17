import { describe, it, expect, vi } from 'vitest';
import { detectInstallPlatform, installGuidance, initInstallPrompt, requestInstall, getInstallSnapshot } from '@/features/installation/install';

describe('PWA installation', () => {
  it('recognizes iPhone, touch iPad in desktop mode, Android, and desktop', () => {
    expect(detectInstallPlatform('Mozilla iPhone Safari')).toBe('ios');
    expect(detectInstallPlatform('Mozilla Macintosh Safari', 5)).toBe('ios');
    expect(detectInstallPlatform('Mozilla Android Chrome')).toBe('android');
    expect(detectInstallPlatform('Mozilla Macintosh Chrome', 0)).toBe('desktop');
    expect(installGuidance('ios')).toContain('Bagikan');
    expect(installGuidance('android')).toContain('Chrome');
  });
  it('captures and consumes browser prompt, then tracks actual installation', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn() }));
    initInstallPrompt();
    expect(await requestInstall()).toBe('unavailable');
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: 'accepted', platform: 'web' }),
    });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(await requestInstall()).toBe('accepted');
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(getInstallSnapshot().installed).toBe(false);
    expect(await requestInstall()).toBe('unavailable');
    window.dispatchEvent(new Event('appinstalled'));
    expect(getInstallSnapshot().installed).toBe(true);
    vi.unstubAllGlobals();
  });
});
