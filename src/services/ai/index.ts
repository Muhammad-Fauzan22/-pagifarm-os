import { appEnv } from '@/lib/env';

export interface AiSummaryRequest {
  scope: 'dashboard' | 'operations' | 'finance';
  prompt: string;
}

export interface AiSummaryResponse {
  available: boolean;
  provider: 'disabled' | 'mock';
  content: string;
}

export interface AiProvider {
  summarize(req: AiSummaryRequest): Promise<AiSummaryResponse>;
}

/**
 * Provider AI nonaktif secara default.
 * Aplikasi PagiFarm OS berfungsi penuh tanpa API AI.
 */
export class DisabledAiProvider implements AiProvider {
  async summarize(_req: AiSummaryRequest): Promise<AiSummaryResponse> {
    return {
      available: false,
      provider: 'disabled',
      content: 'Fitur AI opsional sedang dinonaktifkan. Gunakan ringkasan analitik deterministik.',
    };
  }
}

/** Mock provider khusus untuk pengujian otomatis. */
export class MockAiProvider implements AiProvider {
  async summarize(req: AiSummaryRequest): Promise<AiSummaryResponse> {
    return {
      available: true,
      provider: 'mock',
      content: `[MOCK] Ringkasan ${req.scope}: sistem berjalan normal.`,
    };
  }
}

export function getAiProvider(): AiProvider {
  if (!appEnv.enableAi) {
    return new DisabledAiProvider();
  }
  return new DisabledAiProvider();
}
