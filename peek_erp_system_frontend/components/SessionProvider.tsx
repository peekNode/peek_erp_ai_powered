'use client';

import { useEffect, useRef } from 'react';
import { useAuthStore } from '../store/authStore';
import { authService } from '../services/auth.service';
import { useAuthRefresh } from '../hooks/useAuthRefresh';

/**
 * 🔒 Session Provider
 * On mount: hydrates the in-memory access token from cookie,
 * then fetches the full user profile from /auth/me.
 * Runs once per mount — no infinite loop risk.
 */
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const { accessToken, hydrateSession, updateUser, isAuthenticated } = useAuthStore();
  const hydrated = useRef(false);

  // 🔄 Initialize proactive background token refresh
  useAuthRefresh();

  useEffect(() => {
    // Guard: only run once per mount
    if (hydrated.current) return;
    hydrated.current = true;

    const init = async () => {
      // 1. Try to get token from cookie if not in memory
      let token = accessToken;
      if (!token) {
        const cookieToken = document.cookie
          .split('; ')
          .find((row) => row.startsWith('access_token='))
          ?.split('=')[1];

        if (cookieToken) {
          console.log('[Session] Hydrating memory store from cookie...');
          hydrateSession(cookieToken);
          token = cookieToken;
        }
      }

      // 2. If we have a token, fetch the full user profile
      if (token || isAuthenticated) {
        try {
          const fullUser = await authService.me();
          try {
            const permissions = await authService.mePermissions();
            updateUser({ ...fullUser, permissions });
          } catch {
            updateUser(fullUser);
          }
          console.log('[Session] User profile hydrated:', fullUser.email);
        } catch (err) {
          console.warn('[Session] Could not refresh user profile:', err);
          // Token may be expired — the apiClient interceptor will handle logout
        }
      }
    };

    init();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Mount-only — intentional

  // Always render children — pages handle their own loading states
  return <>{children}</>;
}
