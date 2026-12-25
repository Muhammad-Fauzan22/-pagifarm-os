import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/app/providers/AppContext';
import { AppRouter } from '@/app/router/AppRouter';
import '@/styles/index.css';
import { initAppUpdates } from '@/features/updates/updateClient';
import { ConfirmHost } from '@/components/ui/ConfirmHost';
import { UpdateShell } from '@/features/updates/UpdateShell';
import { translateNativeMessages } from '@/components/ui/fieldMessage';
import { initInstallPrompt } from '@/features/installation/install';

initInstallPrompt();
translateNativeMessages(document);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

initAppUpdates();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <UpdateShell><AppProvider>
        <AppRouter />
      </AppProvider></UpdateShell>
      <ConfirmHost />
    </QueryClientProvider>
  </React.StrictMode>
);
