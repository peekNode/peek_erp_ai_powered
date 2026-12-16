import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { AuthUser, AuthResponse } from '../types/auth.types';
import { decodeJwt } from '../utils/token';
import { clearSession, saveSession } from '../services/session';

interface AuthState {
  user: AuthUser | null;
  isAuthenticated: boolean;
  accessToken: string | null; // 🧠 Memory state (not persisted)
  isHydrated: boolean;
  
  // Actions
  setHydrated: (value: boolean) => void;
  setAuth: (response: AuthResponse) => void;
  updateUser: (user: Partial<AuthUser>) => void;
  logout: () => void;
  hydrateSession: (token: string) => void;
}

/**
 * 📦 Robust Global Auth State
 * Persists basic metadata but keeps tokens in transient memory/cookies
 */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: false,
      accessToken: null, // Initial State
      isHydrated: false,

      setHydrated: (value) => set({ isHydrated: value }),
      
      setAuth: (response) => {
        const { access_token, user } = response;
        const decoded = decodeJwt(access_token);
        saveSession(response);

        set((state) => {
          const fallbackUser = decoded
            ? ({
                id: decoded.sub,
                uuid: decoded.sub,
                roles: decoded.roles || state.user?.roles || [],
                permissions: state.user?.permissions || [],
                email: state.user?.email || '',
                firstName: state.user?.firstName || '',
                lastName: state.user?.lastName || '',
                status: state.user?.status || 'ACTIVE',
              } as unknown as AuthUser)
            : null;

          return {
            user: user || state.user || fallbackUser,
            isAuthenticated: true,
            accessToken: access_token,
          };
        });
      },

      hydrateSession: (token: string) => {
        const decoded = decodeJwt(token);
        set((state) => ({
          accessToken: token,
          isAuthenticated: true,
          user:
            state.user ||
            (decoded
              ? ({
                  id: decoded.sub,
                  uuid: decoded.sub,
                  roles: decoded.roles || [],
                  email: '',
                  firstName: '',
                  lastName: '',
                  status: 'ACTIVE',
                } as unknown as AuthUser)
              : null),
        }));
      },

      updateUser: (userUpdates) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...userUpdates } : null,
        })),

      logout: () => {
        if (typeof window !== 'undefined') {
          clearSession();
          localStorage.removeItem('active_business_id');
          localStorage.removeItem('active_branch_id');
        }
        set({ user: null, isAuthenticated: false, accessToken: null });
      },
    }),
    {
      name: 'peek-auth-v2', // New version suffix to avoid legacy conflicts
      partialize: (state) => ({ 
        user: state.user, 
        isAuthenticated: state.isAuthenticated 
      }), // Only persist non-sensitive state
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    }
  )
);
