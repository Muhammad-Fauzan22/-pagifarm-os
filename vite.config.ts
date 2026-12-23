import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { validateReleaseConfig } from './src/lib/releaseConfig';

export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    validateReleaseConfig(loadEnv(mode, process.cwd(), 'VITE_'), process.env.NETLIFY === 'true' || process.env.CONTEXT === 'production');
  }
  return {
    plugins: [react()],
    resolve: { alias: { '@': path.resolve(__dirname, './src') } },
    build: {
      sourcemap: false,
      manifest: true,
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom', 'react-router-dom'],
            'vendor-query': ['@tanstack/react-query', 'dexie', 'dexie-react-hooks'],
            'vendor-charts': ['recharts'],
            'vendor-forms': ['react-hook-form', 'zod'],
          },
        },
      },
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./tests/setup.ts'],
      include: ['tests/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
      coverage: { reporter: ['text', 'html'] },
    },
  };
});
