'use client';

import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ThemeProvider as NextThemesProvider } from 'next-themes';
import { Toaster } from 'sonner';
import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/store/authStore';

/** Cached API data belongs to one user: drop it all when the logged-in user changes. */
function UserCacheReset() {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const previous = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (previous.current !== undefined && previous.current !== userId) queryClient.clear();
    previous.current = userId;
  }, [userId, queryClient]);
  return null;
}
import { SessionProvider } from './SessionProvider';
import { ThemeSync } from './layout/ThemeSync';
import { SocketProvider } from '@/providers/SocketProvider';
import { NotificationListener } from '@/components/global/NotificationListener';
import { PermissionSyncListener } from '@/components/global/PermissionSyncListener';

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <UserCacheReset />
      <NextThemesProvider
        attribute="class"
        defaultTheme="light"
        themes={["light", "dark", "retail", "soft", "contrast"]}
        enableSystem={false}
        disableTransitionOnChange
      >
        <SessionProvider>
          <SocketProvider>
            <ThemeSync />
            <NotificationListener />
            <PermissionSyncListener />
            {children}
            <Toaster position="top-right" richColors closeButton />
          </SocketProvider>
        </SessionProvider>
      </NextThemesProvider>
    </QueryClientProvider>
  );
}
